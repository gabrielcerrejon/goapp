/**
 * @file scripts/start-tunnel.js
 * Script Automatizado para Levantar Túnel Seguro de ngrok hacia el Servidor Local (Puerto 3000).
 *
 * Flujo:
 * 1. Carga `NGROK_AUTHTOKEN` desde variables de entorno (.env.local, local.env, .env o process.env).
 *    Si falta, avisa en consola con enlace al dashboard de ngrok y finaliza limpiamente.
 * 2. Configura el token en el cliente de ngrok (tanto vía CLI como vía SDK @ngrok/ngrok).
 * 3. Inicia el túnel apuntando a http://localhost:3000.
 * 4. Obtiene y muestra la URL pública HTTPS y la URL exacta del webhook de Sendcloud:
 *    👉 Webhook URL: https://<dominio-ngrok>.ngrok-free.app/api/webhooks/sendcloud
 * 5. Mantiene el proceso vivo con cierre limpio en SIGINT / SIGTERM.
 */

const fs = require('fs');
const path = require('path');
const { execSync, spawn } = require('child_process');

const PORT = process.env.PORT || 3000;

/**
 * Lee variables de entorno sin exponer credenciales en logs.
 */
function loadAuthToken() {
  if (process.env.NGROK_AUTHTOKEN && process.env.NGROK_AUTHTOKEN.trim()) {
    return process.env.NGROK_AUTHTOKEN.trim();
  }

  const candidateFiles = ['.env.local', 'local.env', '.env'];
  for (const file of candidateFiles) {
    const fullPath = path.resolve(process.cwd(), file);
    if (!fs.existsSync(fullPath)) continue;

    try {
      const content = fs.readFileSync(fullPath, 'utf8');
      const lines = content.split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const match = trimmed.match(/^NGROK_AUTHTOKEN\s*=\s*(.*)$/);
        if (match) {
          let val = match[1].trim();
          if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1).trim();
          }
          if (val) return val;
        }
      }
    } catch {}
  }

  return null;
}

/**
 * Añade el token al archivo de configuración global de ngrok usando CLI si está disponible.
 */
function configureCliToken(token) {
  try {
    execSync(`npx ngrok config add-authtoken ${token}`, {
      stdio: 'ignore',
      timeout: 10000,
      windowsHide: true,
    });
  } catch (err) {
    // Si falla el comando CLI, el SDK @ngrok/ngrok usará el token en memoria
  }
}

async function main() {
  console.log('\n\x1b[36m========================================================================\x1b[0m');
  console.log('\x1b[1m\x1b[36m  🚀 INICIALIZANDO TÚNEL NGROK PARA PURO RESET (PUERTO ' + PORT + ')\x1b[0m');
  console.log('\x1b[36m========================================================================\x1b[0m\n');

  const authtoken = loadAuthToken();

  if (!authtoken) {
    console.error('\x1b[31m[ERROR]\x1b[0m Falta configurar NGROK_AUTHTOKEN en .env.local.');
    console.error('\x1b[33mConsigue tu token gratuito en https://dashboard.ngrok.com/get-started/your-authtoken\x1b[0m\n');
    console.error('Añade la siguiente línea en tu archivo .env.local:');
    console.error('NGROK_AUTHTOKEN=tu_token_aqui\n');
    process.exit(1);
  }

  console.log('\x1b[32m✔\x1b[0m Token de autenticación de ngrok detectado correctamente.');

  // Configurar token en CLI
  configureCliToken(authtoken);

  let listener = null;
  let publicUrl = null;

  // 1. Intentar iniciar túnel mediante @ngrok/ngrok oficial
  try {
    const ngrok = require('@ngrok/ngrok');
    console.log('\x1b[34mℹ\x1b[0m Conectando con los servidores de ngrok...');
    listener = await ngrok.forward({
      addr: Number(PORT),
      authtoken: authtoken,
    });
    publicUrl = listener.url();
  } catch (sdkError) {
    console.warn('\x1b[33m[Aviso SDK]\x1b[0m Intentando arranque mediante proceso ngrok CLI:', sdkError.message);
  }

  // 2. Si el SDK no devolvió URL, usar CLI directo como fallback
  if (!publicUrl) {
    try {
      const ngrokProc = spawn('npx', ['ngrok', 'http', String(PORT)], {
        stdio: ['ignore', 'pipe', 'pipe'],
        shell: true,
      });

      // Esperar a que el API local de ngrok (puerto 4040) esté disponible
      for (let attempt = 0; attempt < 15; attempt++) {
        await new Promise((r) => setTimeout(r, 1000));
        try {
          const res = await fetch('http://127.0.0.1:4040/api/tunnels');
          if (res.ok) {
            const data = await res.json();
            const httpsTunnel = (data.tunnels || []).find((t) => t.public_url && t.public_url.startsWith('https://'));
            if (httpsTunnel) {
              publicUrl = httpsTunnel.public_url;
              break;
            }
          }
        } catch {}
      }

      if (!publicUrl) {
        throw new Error('No se pudo obtener la URL pública de ngrok en http://127.0.0.1:4040/api/tunnels');
      }

      process.on('SIGINT', () => {
        try { ngrokProc.kill(); } catch {}
        process.exit(0);
      });
      process.on('SIGTERM', () => {
        try { ngrokProc.kill(); } catch {}
        process.exit(0);
      });
    } catch (cliErr) {
      console.error('\x1b[31m[ERROR]\x1b[0m No se pudo levantar el túnel de ngrok:', cliErr.message);
      process.exit(1);
    }
  }

  const sendcloudWebhookUrl = `${publicUrl.replace(/\/+$/, '')}/api/webhooks/sendcloud`;
  const stripeWebhookUrl = `${publicUrl.replace(/\/+$/, '')}/api/webhooks/stripe`;

  console.log('\n\x1b[32m========================================================================\x1b[0m');
  console.log('\x1b[1m\x1b[32m  ✔ TÚNEL NGROK ESTABLECIDO CON ÉXITO\x1b[0m');
  console.log('\x1b[32m========================================================================\x1b[0m');
  console.log(`\n  🌐 URL Pública:        \x1b[1m\x1b[36m${publicUrl}\x1b[0m`);
  console.log(`  👉 Webhook Sendcloud:   \x1b[1m\x1b[33m${sendcloudWebhookUrl}\x1b[0m`);
  console.log(`  💳 Webhook Stripe:      \x1b[35m${stripeWebhookUrl}\x1b[0m`);
  console.log('\n\x1b[1mInstrucciones para Sendcloud:\x1b[0m');
  console.log('1. Entra en tu panel de Sendcloud -> Ajustes -> Integraciones.');
  console.log('2. En la sección "Webhook de cambio de estado del paquete", pega:');
  console.log(`   \x1b[1m\x1b[33m${sendcloudWebhookUrl}\x1b[0m`);
  console.log('3. Guarda los cambios. ¡Listo para recibir eventos en tiempo real!\n');
  console.log('\x1b[1m\x1b[32m🟢 Túnel activo y escuchando peticiones hacia http://localhost:' + PORT + '...\x1b[0m');
  console.log('\x1b[90m(Mantén esta terminal abierta. Pulsa Ctrl+C cuando desees detener el túnel)\x1b[0m\n');

  // Mantener proceso en ejecución permanentemente con un timer activo en el event loop de Node.js
  const keepAlive = setInterval(() => {}, 1000 * 60 * 60);

  // Manejo de cierre limpio
  const cleanup = async () => {
    clearInterval(keepAlive);
    console.log('\n\x1b[33mCerrando túnel ngrok...\x1b[0m');
    if (listener && typeof listener.close === 'function') {
      try {
        await listener.close();
      } catch {}
    }
    console.log('\x1b[32m✔ Túnel cerrado limpiamente.\x1b[0m');
    process.exit(0);
  };

  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);

  // Prevenir salida accidental
  await new Promise(() => {});
}

main().catch((err) => {
  console.error('\x1b[31m[ERROR CRÍTICO]\x1b[0m', err);
  process.exit(1);
});
