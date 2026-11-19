import { readFileSync, writeFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import { execSync, spawn } from 'child_process';

const envPath = resolve(process.cwd(), '.env.local');

// 1. Leer .env.local
let envContent = '';
if (existsSync(envPath)) {
  envContent = readFileSync(envPath, 'utf-8');
}

// Extraer STRIPE_SECRET_KEY
const secretMatch = envContent.match(/^STRIPE_SECRET_KEY\s*=\s*["']?([^"'\r\n]+)["']?/m);
const stripeKey = secretMatch ? secretMatch[1].trim() : null;

if (!stripeKey) {
  console.error('\x1b[31m[ERROR]\x1b[0m No se encontró STRIPE_SECRET_KEY en .env.local.');
  console.error('Por favor, añade tu clave secreta de Stripe en .env.local: STRIPE_SECRET_KEY=sk_test_...');
  process.exit(1);
}

console.log('\x1b[36m[Stripe Auto-Sync]\x1b[0m Clave STRIPE_SECRET_KEY detectada en .env.local.');

// Ruta al ejecutable de stripe
const stripeExe = 'stripe';

// 2. Obtener webhook secret con --print-secret
let webhookSecret = null;
try {
  const secretOutput = execSync(`"${stripeExe}" listen --api-key ${stripeKey} --print-secret`, {
    encoding: 'utf-8',
    stdio: ['pipe', 'pipe', 'ignore'],
    timeout: 10000
  });
  const match = secretOutput.trim().match(/(whsec_[a-zA-Z0-9_]+)/);
  if (match) {
    webhookSecret = match[1];
  }
} catch (err) {
  console.warn('\x1b[33m[AVISO]\x1b[0m No se pudo obtener el secreto automáticamente:', err.message);
}

// 3. Escribir o actualizar STRIPE_WEBHOOK_SECRET en .env.local si lo hemos obtenido
if (webhookSecret) {
  console.log(`\x1b[32m[Stripe Auto-Sync]\x1b[0m Secreto obtenido: ${webhookSecret}`);
  
  if (envContent.includes('STRIPE_WEBHOOK_SECRET=')) {
    envContent = envContent.replace(
      /^STRIPE_WEBHOOK_SECRET\s*=\s*.*$/m,
      `STRIPE_WEBHOOK_SECRET="${webhookSecret}"`
    );
  } else {
    envContent = envContent.trimEnd() + `\n\n# Stripe Webhook Secret (auto-generado por stripe-listen)\nSTRIPE_WEBHOOK_SECRET="${webhookSecret}"\n`;
  }
  
  writeFileSync(envPath, envContent, 'utf-8');
  console.log('\x1b[32m[Stripe Auto-Sync]\x1b[0m .env.local actualizado con STRIPE_WEBHOOK_SECRET con éxito.');
}

// 4. Iniciar el túnel de reenvío de eventos
console.log('\x1b[36m[Stripe Listener]\x1b[0m Iniciando escucha de eventos hacia localhost:3000/api/stripe/webhook ...');

const events = 'checkout.session.completed,checkout.session.expired,payment_intent.payment_failed';
const child = spawn(
  stripeExe,
  ['listen', '--api-key', stripeKey, '--events', events, '--forward-to', 'localhost:3000/api/stripe/webhook'],
  { stdio: 'inherit', shell: true }
);

child.on('exit', (code) => {
  process.exit(code || 0);
});
