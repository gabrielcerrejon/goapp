import { chromium } from 'playwright-core';
import fs from 'fs';
import path from 'path';

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const OUT_DIR = path.resolve('screenshots/fase1a');

if (!fs.existsSync(OUT_DIR)) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

async function capturePhase1A() {
  console.log('=== GENERANDO CAPTURAS FASE 1A EN screenshots/fase1a/ ===');
  const browser = await chromium.launch({ executablePath: EDGE_PATH, headless: true });

  // 1. Live Desktop
  console.log('1. Capturing Live Desktop...');
  const liveDeskCtx = await browser.newContext({ viewport: { width: 1536, height: 900 } });
  const liveDeskPage = await liveDeskCtx.newPage();
  await liveDeskPage.goto('http://localhost:3000/es-ES', { waitUntil: 'domcontentloaded' });
  await liveDeskPage.waitForSelector('section#sec_muzw8god_fmtl');
  await liveDeskPage.waitForTimeout(1500);
  const liveDeskEl = await liveDeskPage.$('section#sec_muzw8god_fmtl');
  await liveDeskEl.screenshot({ path: path.join(OUT_DIR, 'live-hero-desktop.png') });
  await liveDeskCtx.close();

  // 2. Editor Desktop
  console.log('2. Capturing Editor Desktop...');
  const edDeskCtx = await browser.newContext({ viewport: { width: 1536, height: 900 } });
  const edDeskPage = await edDeskCtx.newPage();
  await edDeskPage.addInitScript(() => {
    localStorage.setItem('admin_editor_experience_mode', 'pro');
  });
  await edDeskPage.goto('http://localhost:3000/es-ES/admin/homepage', { waitUntil: 'domcontentloaded' });
  await edDeskPage.waitForSelector('[data-simulator="true"]');
  await edDeskPage.waitForTimeout(2000);
  const edDeskEl = await edDeskPage.$('[data-simulator="true"] section#sec_muzw8god_fmtl');
  await edDeskEl.screenshot({ path: path.join(OUT_DIR, 'editor-hero-desktop.png') });

  // 3. Editor Mobile
  console.log('3. Capturing Editor Mobile...');
  const mobileToggleBtn = await edDeskPage.$('button[title*="Móvil"], button[aria-label*="Móvil"]') ||
    await edDeskPage.$('button:has(svg.lucide-smartphone)');
  if (mobileToggleBtn) {
    await mobileToggleBtn.click();
    await edDeskPage.waitForTimeout(2000);
  }
  const edMobEl = await edDeskPage.$('.builder-mobile-canvas section#sec_muzw8god_fmtl') ||
    await edDeskPage.$('section#sec_muzw8god_fmtl');
  await edMobEl.screenshot({ path: path.join(OUT_DIR, 'editor-hero-mobile.png') });
  await edDeskCtx.close();

  // 4. Live Mobile
  console.log('4. Capturing Live Mobile...');
  const liveMobCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const liveMobPage = await liveMobCtx.newPage();
  await liveMobPage.goto('http://localhost:3000/es-ES', { waitUntil: 'domcontentloaded' });
  await liveMobPage.waitForSelector('section#sec_muzw8god_fmtl');
  await liveMobPage.waitForTimeout(1500);
  const liveMobEl = await liveMobPage.$('section#sec_muzw8god_fmtl');
  await liveMobEl.screenshot({ path: path.join(OUT_DIR, 'live-hero-mobile.png') });
  await liveMobCtx.close();

  await browser.close();
  console.log('Todas las capturas guardadas en screenshots/fase1a/');
}

capturePhase1A().catch(console.error);
