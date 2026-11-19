import WebSocket from 'ws';
import { spawn } from 'child_process';
import http from 'http';
import fs from 'fs';
import path from 'path';

const EDGE_PATH = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const PORT = 9222;
const USER_DATA_DIR = path.resolve('scratch/edge_clean_run_3001');

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function httpGet(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          resolve(data);
        }
      });
    }).on('error', reject);
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.id = 1;
    this.callbacks = new Map();
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.on('open', resolve);
      this.ws.on('error', reject);
      this.ws.on('message', (msg) => {
        const parsed = JSON.parse(msg.toString());
        if (parsed.id && this.callbacks.has(parsed.id)) {
          const { resolve, reject } = this.callbacks.get(parsed.id);
          this.callbacks.delete(parsed.id);
          if (parsed.error) reject(parsed.error);
          else resolve(parsed.result);
        }
      });
    });
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.id++;
      this.callbacks.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    if (this.ws) {
      this.ws.close();
    }
  }
}

async function main() {
  const visualDir = path.resolve('argon_context/visual_references');
  const brandingDir = path.resolve('argon_context/branding');
  const docsDir = path.resolve('argon_context/docs');

  fs.mkdirSync(visualDir, { recursive: true });
  fs.mkdirSync(brandingDir, { recursive: true });
  fs.mkdirSync(docsDir, { recursive: true });

  // Copy branding
  if (fs.existsSync('public/brand')) {
    const brandFiles = fs.readdirSync('public/brand');
    for (const file of brandFiles) {
      fs.copyFileSync(path.join('public/brand', file), path.join(brandingDir, file));
    }
  }

  // Copy docs
  if (fs.existsSync('design.md')) fs.copyFileSync('design.md', path.join(docsDir, 'design.md'));
  if (fs.existsSync('README.md')) fs.copyFileSync('README.md', path.join(docsDir, 'README.md'));
  if (fs.existsSync('docs/TARGET_ARCHITECTURE.md')) {
    fs.copyFileSync('docs/TARGET_ARCHITECTURE.md', path.join(docsDir, 'TARGET_ARCHITECTURE.md'));
  }

  console.log('Starting Edge headless browser...');
  const edgeProc = spawn(EDGE_PATH, [
    '--headless=new',
    '--disable-gpu',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${USER_DATA_DIR}`,
    '--no-first-run',
    '--window-size=1920,1080',
    'about:blank'
  ]);

  await sleep(2500);

  try {
    const tabs = await httpGet(`http://localhost:${PORT}/json/list`);
    const targetTab = tabs[0];
    const wsUrl = targetTab.webSocketDebuggerUrl;

    const client = new CDPClient(wsUrl);
    await client.connect();

    await client.send('Network.enable');
    await client.send('Page.enable');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 1920,
      height: 1080,
      deviceScaleFactor: 1,
      mobile: false
    });

    // Set cookies for port 3001
    await client.send('Network.setCookie', {
      url: 'http://localhost:3001',
      name: 'cookie_consent_2026',
      value: encodeURIComponent(JSON.stringify({
        essential: true,
        analytics: true,
        marketing: true,
        timestamp: Date.now(),
        version: "2026.1"
      }))
    });

    await client.send('Network.setCookie', {
      url: 'http://localhost:3001',
      name: 'dev_admin',
      value: 'true'
    });

    const tasks = [
      {
        filename: 'real_01_tienda_inicio.png',
        url: 'http://localhost:3001/es-ES',
        waitMs: 4000,
        preEvaluate: null
      },
      {
        filename: 'real_02_catalogo_categorias.png',
        url: 'http://localhost:3001/es-ES/categories',
        waitMs: 4000,
        preEvaluate: null
      },
      {
        filename: 'real_03_pagina_carrito.png',
        url: 'http://localhost:3001/es-ES/cart',
        waitMs: 4000,
        preEvaluate: `
          (() => {
            const sample = [
              {
                id: 'cart_item_1',
                productId: 'prod-1',
                name: 'Sudadera Boxy Cut Heavyweight · NOXA',
                price: 6500,
                quantity: 1,
                image: '/puro-reset-pantera-y-amigos.webp',
                options: [{ name: 'Tallas', value: 'M' }],
                reservedOptionValue: 'M',
                selectedForCheckout: true,
                createdAt: Date.now(),
                expiresAt: Date.now() + 7 * 86400000
              },
              {
                id: 'cart_item_2',
                productId: 'prod-1',
                name: 'Zapatillas Retro Runner Noxa Speed',
                price: 8900,
                quantity: 1,
                image: '/puro-reset-pantera-y-amigos.webp',
                options: [{ name: 'Tallas', value: 'L' }],
                reservedOptionValue: 'L',
                selectedForCheckout: true,
                createdAt: Date.now(),
                expiresAt: Date.now() + 7 * 86400000
              }
            ];
            localStorage.setItem('guest_cart', JSON.stringify(sample));
            window.dispatchEvent(new CustomEvent('guest_cart_updated', { detail: sample }));
          })()
        `
      },
      {
        filename: 'real_04_checkout_stripe_inpost.png',
        url: 'http://localhost:3001/es-ES/checkout',
        waitMs: 4500,
        preEvaluate: `
          (() => {
            const sample = [
              {
                id: 'cart_item_1',
                productId: 'prod-1',
                name: 'Sudadera Boxy Cut Heavyweight · NOXA',
                price: 6500,
                quantity: 1,
                image: '/puro-reset-pantera-y-amigos.webp',
                options: [{ name: 'Tallas', value: 'M' }],
                reservedOptionValue: 'M',
                selectedForCheckout: true,
                createdAt: Date.now(),
                expiresAt: Date.now() + 7 * 86400000
              }
            ];
            localStorage.setItem('guest_cart', JSON.stringify(sample));
          })()
        `
      },
      {
        filename: 'real_05_admin_dashboard_estadisticas.png',
        url: 'http://localhost:3001/es-ES/admin',
        waitMs: 4000,
        preEvaluate: null
      },
      {
        filename: 'real_06_admin_gestion_pedidos.png',
        url: 'http://localhost:3001/es-ES/admin/orders',
        waitMs: 3500,
        preEvaluate: null
      },
      {
        filename: 'real_07_admin_control_inventario.png',
        url: 'http://localhost:3001/es-ES/admin/inventory',
        waitMs: 3500,
        preEvaluate: null
      },
      {
        filename: 'real_08_admin_editor_homepage_cms.png',
        url: 'http://localhost:3001/es-ES/admin/homepage',
        waitMs: 3500,
        preEvaluate: null
      },
      {
        filename: 'real_09_etiqueta_envio_imprimible.png',
        url: 'http://localhost:3001/api/shipping/label?orderId=ORD-772910',
        waitMs: 2500,
        preEvaluate: null
      }
    ];

    for (const t of tasks) {
      console.log(`Processing ${t.filename} (${t.url})...`);
      await client.send('Page.navigate', { url: t.url });
      await sleep(t.waitMs);

      if (t.preEvaluate) {
        await client.send('Runtime.evaluate', { expression: t.preEvaluate });
        await sleep(1500);
      }

      // Hide cookie banners and Next.js dev overlay for clean aesthetic
      await client.send('Runtime.evaluate', {
        expression: `
          (() => {
            const b = document.querySelector('aside[aria-label*="cookies" i], aside[aria-label*="Consentimiento" i]');
            if (b) b.style.display = 'none';
            const portal = document.querySelector('nextjs-portal');
            if (portal) portal.style.display = 'none';
          })()
        `
      });

      const { data } = await client.send('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: false
      });

      const buffer = Buffer.from(data, 'base64');
      const outPath = path.join(visualDir, t.filename);
      fs.writeFileSync(outPath, buffer);
      console.log(`✓ Saved ${t.filename} (${buffer.length} bytes)`);
    }

    client.close();
    console.log('All real screenshots generated successfully!');
  } finally {
    edgeProc.kill();
  }
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
