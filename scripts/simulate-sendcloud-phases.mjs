#!/usr/bin/env node

/**
 * @file scripts/simulate-sendcloud-phases.mjs
 * ==============================================================================
 * SIMULADOR INTERACTIVO DE FASES Y WEBHOOKS DE SENDCLOUD (PURO RESET)
 * ==============================================================================
 * Permite avanzar cualquier pedido o devolución por todas las fases oficiales
 * de la máquina de estados de Sendcloud mediante llamadas webhook auténticas a:
 *   POST http://localhost:3000/api/webhooks/sendcloud
 *
 * FASES DISPONIBLES:
 *   1. Preparando (Status 1000: Ready to send)
 *   2. Enviado (Status 3: Handover to carrier / En route to sorting center)
 *   3. En tránsito (Status 22: Driver en route / En reparto)
 *   4. Entregado al cliente (Status 11: Delivered) -> Desbloquea Devolución (14 días)
 *   5. Devolución: Entregado al repartidor (Status 3 sobre paquete RET-)
 *
 * USO:
 *   npm run sendcloud:simulate
 *   O con argumentos directos:
 *   node scripts/simulate-sendcloud-phases.mjs <orderId> <fase 1-5>
 * ==============================================================================
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import readline from 'readline';

// 1. Cargar variables de entorno desde .env.local / .env
function loadEnv() {
  const envFiles = ['.env.local', 'local.env', '.env'];
  for (const f of envFiles) {
    const full = path.resolve(process.cwd(), f);
    if (!fs.existsSync(full)) continue;
    try {
      const content = fs.readFileSync(full, 'utf8');
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx > 0) {
          const key = trimmed.slice(0, eqIdx).trim();
          let val = trimmed.slice(eqIdx + 1).trim();
          if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
          }
          if (!process.env[key]) {
            process.env[key] = val;
          }
        }
      }
    } catch {}
  }
}
loadEnv();

const PORT = process.env.PORT || 3000;
const SITE_URL = process.env.TARGET_URL || `http://localhost:${PORT}`;
const WEBHOOK_URL = `${SITE_URL}/api/webhooks/sendcloud`;
const WEBHOOK_SECRET = process.env.SENDCLOUD_WEBHOOK_SECRET || process.env.SENDCLOUD_SECRET_KEY || '';

// Colores de consola editorial
const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
  red: '\x1b[31m',
  bgBlue: '\x1b[44m',
};

// Conexión opcional a Firebase Admin para listar pedidos reales
let adminDB = null;
let adminApp = null;
async function initFirebaseAdmin() {
  if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
    try {
      const adminModule = await import('firebase-admin');
      const admin = adminModule.default;
      if (!admin.apps.length) {
        adminApp = admin.initializeApp({
          credential: admin.credential.cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
          }),
        });
      } else {
        adminApp = admin.apps[0];
      }
      adminDB = admin.firestore();
    } catch (e) {
      // Ignorar si falla, el simulador puede funcionar pidiendo el ID manualmente
    }
  }
}

async function cleanExit(code = 0) {
  if (adminApp) {
    try {
      await adminApp.delete();
    } catch {}
  }
  process.exit(code);
}

/**
 * Firma el payload con HMAC-SHA256 si existe SENDCLOUD_WEBHOOK_SECRET
 */
function signPayload(bodyStr) {
  if (!WEBHOOK_SECRET) return {};
  const hash = crypto.createHmac('sha256', WEBHOOK_SECRET).update(bodyStr).digest('hex');
  return {
    'sendcloud-signature': hash,
  };
}

/**
 * Envía el webhook simulado a la API local
 */
async function dispatchWebhook(payload) {
  const bodyStr = JSON.stringify(payload);
  const signatureHeaders = signPayload(bodyStr);

  const res = await fetch(WEBHOOK_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...signatureHeaders,
    },
    body: bodyStr,
    signal: AbortSignal.timeout(30000), // 30s de margen para compilación on-demand en desarrollo
  });

  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }

  return { status: res.status, ok: res.ok, body: json };
}

/**
 * Fases de Sendcloud
 */
const PHASES = [
  {
    num: '1',
    name: 'Preparando (Ready to send)',
    statusId: 1000,
    statusMessage: 'Ready to send / Anunciado',
    carrier: 'Correos Express',
    description: 'Etiqueta lista en almacén. Pedido cambia a "preparando".',
    target: 'order',
  },
  {
    num: '2',
    name: 'Enviado / Entregado al transportista',
    statusId: 3,
    statusMessage: 'En route to sorting center / Handover to carrier',
    carrier: 'Correos Express',
    description: 'El repartidor recoge el paquete. Pedido cambia a "enviado" y registra shippedAt.',
    target: 'order',
  },
  {
    num: '3',
    name: 'En tránsito / En reparto',
    statusId: 22,
    statusMessage: 'Driver en route / En reparto',
    carrier: 'Correos Express',
    description: 'El paquete sale a reparto a domicilio. Pedido cambia a "en tránsito".',
    target: 'order',
  },
  {
    num: '4',
    name: 'Entregado al cliente (Delivered)',
    statusId: 11,
    statusMessage: 'Delivered to recipient',
    carrier: 'Correos Express',
    description: 'Paquete entregado. Desbloquea botón "Solicitar Devolución (14 días)" en el área de cliente.',
    target: 'order',
  },
  {
    num: '5',
    name: 'Devolución: Entregado al repartidor (Handover RET-)',
    statusId: 3,
    statusMessage: 'En route to sorting center / Handover to carrier',
    carrier: 'Correos Express',
    description: 'Cliente entrega el paquete de retorno. Estado cambia a "entregado al repartidor". Activa botón "Recibido" en /admin/returns.',
    target: 'return',
  },
];

async function executePhase(orderId, phaseNum) {
  const phase = PHASES.find((p) => p.num === String(phaseNum));
  if (!phase) {
    console.log(`${c.red}Fase no reconocida: ${phaseNum}${c.reset}`);
    return;
  }

  console.log(`\n${c.bold}${c.cyan}════════════════════════════════════════════════════════════════════════════════${c.reset}`);
  console.log(`${c.bold}${c.yellow}▶ EJECUTANDO FASE ${phase.num}: ${phase.name}${c.reset}`);
  console.log(`${c.dim}  ${phase.description}${c.reset}`);
  console.log(`${c.dim}  Destino Webhook: ${WEBHOOK_URL}${c.reset}`);
  console.log(`${c.bold}${c.cyan}════════════════════════════════════════════════════════════════════════════════${c.reset}`);

  // Identificador del paquete de devolución o del pedido normal
  const isReturn = phase.target === 'return';
  const orderNumber = isReturn ? (orderId.startsWith('RET-') ? orderId : `RET-${orderId}`) : orderId;
  const trackingNumber = isReturn ? `RET-003400998877` : `0034001234567890`;
  const parcelId = isReturn ? 88776655 : 99881122;

  const payload = {
    action: 'parcel_status_changed',
    timestamp: new Date().toISOString(),
    parcel: {
      id: parcelId,
      order_number: orderNumber,
      tracking_number: trackingNumber,
      tracking_url: `https://tracking.sendcloud.sc/forward?code=${trackingNumber}`,
      carrier: {
        name: phase.carrier,
        code: 'correos_express',
      },
      status: {
        id: phase.statusId,
        message: phase.statusMessage,
      },
    },
  };

  try {
    const response = await dispatchWebhook(payload);
    console.log(`\n${c.bold}Respuesta Servidor HTTP ${response.status}:${c.reset}`);
    console.log(JSON.stringify(response.body, null, 2));

    if (response.ok) {
      console.log(`\n${c.green}✔ FASE ${phase.num} DISPARADA CORRECTAMENTE.${c.reset}`);
      if (phase.num === '4') {
        console.log(`${c.bold}${c.green}👉 Acción recomendada ahora:${c.reset} Ve a tu panel de usuario (${SITE_URL}/es-ES/account/orders/${orderId}) y verás el botón para ${c.bold}"Solicitar Devolución"${c.reset}.`);
      } else if (phase.num === '5') {
        console.log(`${c.bold}${c.green}👉 Acción recomendada ahora:${c.reset} Ve a la sección de administración (${SITE_URL}/es-ES/admin/returns). Verás el estado ${c.bold}"Entregado al Repartidor"${c.reset} y el botón ${c.bold}"Recibido"${c.reset} para ejecutar el desglose y reembolso de Stripe.`);
      }
    } else {
      console.log(`\n${c.red}✖ El webhook respondió con error. Asegúrate de que el servidor está corriendo en ${SITE_URL} (npm run dev).${c.reset}`);
    }
  } catch (err) {
    console.log(`\n${c.red}✖ Error conectando con el servidor en ${WEBHOOK_URL}:${c.reset}`, err.message);
    console.log(`${c.yellow}Asegúrate de tener corriendo 'npm run dev' en otra terminal.${c.reset}\n`);
  }
}

async function promptMenu(orderId) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const question = (q) => new Promise((resolve) => rl.question(q, resolve));

  while (true) {
    console.log(`\n${c.bold}${c.white}════════════════════════════════════════════════════════════════════════════════${c.reset}`);
    console.log(`${c.bold}${c.yellow}  📦 SIMULADOR DE FASES DE SENDCLOUD | PEDIDO: ${c.cyan}${orderId}${c.reset}`);
    console.log(`${c.bold}${c.white}════════════════════════════════════════════════════════════════════════════════${c.reset}`);
    console.log(`${c.bold}Elige la fase de Sendcloud que deseas enviar al webhook:${c.reset}\n`);

    for (const p of PHASES) {
      console.log(`  ${c.bold}[${p.num}]${c.reset} ${p.name.padEnd(46)} ${c.dim}(Status ${p.statusId})${c.reset}`);
    }
    console.log(`  ${c.bold}[6]${c.reset} Ciclo guiado automático (Fases 1 a 4 paso a paso)`);
    console.log(`  ${c.bold}[7]${c.reset} Cambiar ID de pedido seleccionado`);
    console.log(`  ${c.bold}[0]${c.reset} Salir del simulador\n`);

    const opt = (await question(`${c.bold}Selecciona opción (0-7): ${c.reset}`)).trim();

    if (opt === '0') {
      rl.close();
      console.log(`${c.dim}Simulador cerrado.${c.reset}\n`);
      await cleanExit(0);
    } else if (opt === '7') {
      const newId = (await question(`${c.bold}Introduce nuevo ID de pedido: ${c.reset}`)).trim();
      if (newId) orderId = newId;
    } else if (opt === '6') {
      for (const p of ['1', '2', '3', '4']) {
        await executePhase(orderId, p);
        console.log(`\n${c.dim}Pausa de 2 segundos para inspeccionar el panel...${c.reset}`);
        await new Promise((r) => setTimeout(r, 2000));
      }
      console.log(`\n${c.green}✔ Ciclo completado. Ahora solicita la devolución en la web y luego ejecuta la opción [5].${c.reset}`);
    } else if (['1', '2', '3', '4', '5'].includes(opt)) {
      await executePhase(orderId, opt);
    } else {
      console.log(`${c.red}Opción no válida.${c.reset}`);
    }
  }
}

async function main() {
  await initFirebaseAdmin();

  const args = process.argv.slice(2);
  let orderId = args[0];
  const phaseArg = args[1];

  // Si se pasaron argumentos directos: node scripts/simulate-sendcloud-phases.mjs <orderId> <phase>
  if (orderId && phaseArg) {
    await executePhase(orderId, phaseArg);
    await cleanExit(0);
  }

  // Si no se pasó orderId, intentar listar pedidos de Firestore si adminDB está disponible
  if (!orderId && adminDB) {
    try {
      const snap = await adminDB.collection('orders').orderBy('createdAt', 'desc').limit(5).get();
      if (!snap.empty) {
        console.log(`\n${c.bold}Pedidos recientes detectados en la base de datos:${c.reset}`);
        const orders = [];
        let i = 1;
        snap.forEach((doc) => {
          const d = doc.data();
          orders.push({ id: doc.id, ...d });
          console.log(`  ${c.cyan}[${i}]${c.reset} ID: ${c.bold}${doc.id}${c.reset} | Envío: ${c.yellow}${d.shippingStatus || 'pendiente'}${c.reset} | Cliente: ${d.customerName || d.customerEmail || 'Anónimo'}`);
          i++;
        });

        const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        const answer = await new Promise((res) => rl.question(`\nElige número (1-${orders.length}) o escribe un Order ID: `, res));
        rl.close();

        const num = parseInt(answer.trim(), 10);
        if (num >= 1 && num <= orders.length) {
          orderId = orders[num - 1].id;
        } else if (answer.trim()) {
          orderId = answer.trim();
        }
      }
    } catch (e) {
      // Ignorar
    }
  }

  if (!orderId) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answer = await new Promise((res) => rl.question(`\n${c.bold}Introduce el ID del pedido a simular (ej. ORD-2026-TEST): ${c.reset}`, res));
    rl.close();
    orderId = answer.trim() || 'ORD-TEST-001';
  }

  await promptMenu(orderId);
}

main().catch(console.error);
