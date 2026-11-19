import WebSocket from 'ws';
import { spawn } from 'child_process';
import http from 'http';
import fs from 'fs';
import path from 'path';

const EDGE_PATH = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const PORT = 9222;
const USER_DATA_DIR = path.resolve('scratch/edge_profile_clean');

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
  const outDir = path.resolve('argon_context/visual_references');
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  console.log('Starting Edge with remote debugging...');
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
    console.log('Connecting to WS:', wsUrl);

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

    // Set cookies to bypass cookie banner and enable dev admin
    await client.send('Network.setCookie', {
      name: 'cookie_consent_2026',
      value: encodeURIComponent(JSON.stringify({
        essential: true,
        analytics: true,
        marketing: true,
        timestamp: Date.now(),
        version: "2026.1"
      })),
      domain: 'localhost',
      path: '/'
    });

    await client.send('Network.setCookie', {
      name: 'dev_admin',
      value: 'true',
      domain: 'localhost',
      path: '/'
    });

    const screens = [
      {
        name: 'real_01_store_home.png',
        url: 'http://localhost:3000/es-ES',
        waitMs: 3500
      },
      {
        name: 'real_02_store_catalog.png',
        url: 'http://localhost:3000/es-ES/categories',
        waitMs: 3500
      },
      {
        name: 'real_03_cart_view.png',
        url: 'http://localhost:3000/es-ES/cart',
        waitMs: 3000
      },
      {
        name: 'real_04_checkout_stripe.png',
        url: 'http://localhost:3000/es-ES/checkout',
        waitMs: 3500
      },
      {
        name: 'real_05_admin_dashboard.png',
        url: 'http://localhost:3000/es-ES/admin',
        waitMs: 4000
      },
      {
        name: 'real_06_admin_orders.png',
        url: 'http://localhost:3000/es-ES/admin/orders',
        waitMs: 3500
      },
      {
        name: 'real_07_admin_inventory.png',
        url: 'http://localhost:3000/es-ES/admin/inventory',
        waitMs: 3500
      },
      {
        name: 'real_08_admin_homepage_editor.png',
        url: 'http://localhost:3000/es-ES/admin/homepage',
        waitMs: 3500
      },
      {
        name: 'real_09_shipping_label_printable.png',
        url: 'http://localhost:3000/api/shipping/label?orderId=ORD-772910',
        waitMs: 2500
      }
    ];

    for (const sc of screens) {
      console.log(`Navigating to ${sc.url}...`);
      await client.send('Page.navigate', { url: sc.url });
      await sleep(sc.waitMs);

      // Hide cookie banners and Next.js dev portal overlays for pristine presentation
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

      console.log(`Capturing screenshot ${sc.name}...`);
      const { data } = await client.send('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: false
      });

      const buffer = Buffer.from(data, 'base64');
      const outPath = path.join(outDir, sc.name);
      fs.writeFileSync(outPath, buffer);
      console.log(`Saved: ${outPath} (${buffer.length} bytes)`);
    }

    client.close();
    console.log('All real screenshots captured successfully!');
  } finally {
    edgeProc.kill();
  }
}

main().catch(err => {
  console.error('Error during capture:', err);
  process.exit(1);
});
