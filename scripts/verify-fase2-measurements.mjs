import { chromium } from 'playwright-core';
import fs from 'fs';
import path from 'path';

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const OUT_DIR = path.resolve('screenshots/fase2');

if (!fs.existsSync(OUT_DIR)) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

async function runFase2Verification() {
  console.log('=== VERIFICACIÓN FASE 2: MEDICIONES Y CAPTURAS CON Y SIN RECORTE ===');
  const browser = await chromium.launch({ executablePath: EDGE_PATH, headless: true });

  const results = {
    withoutCrop: { desktop: {}, mobile: {} },
    withCrop: { desktop: {}, mobile: {} },
  };

  // -----------------------------------------------------------------
  // 1. SIN RECORTE (ESTADO BASE)
  // -----------------------------------------------------------------
  console.log('\n[1/4] Capturando estado SIN RECORTE...');

  // Live Desktop (1536x900)
  const liveDeskCtx = await browser.newContext({ viewport: { width: 1536, height: 900 } });
  const liveDeskPage = await liveDeskCtx.newPage();
  await liveDeskPage.goto('http://localhost:3000/es-ES', { waitUntil: 'domcontentloaded' });
  await liveDeskPage.waitForSelector('section#sec_muzw8god_fmtl');
  await liveDeskPage.waitForTimeout(1500);

  const heroLiveDesk = await liveDeskPage.$('section#sec_muzw8god_fmtl');
  await heroLiveDesk.screenshot({ path: path.join(OUT_DIR, 'live-hero-desktop-without-crop.png') });

  results.withoutCrop.desktop.live = await liveDeskPage.evaluate(() => {
    const sec = document.querySelector('section#sec_muzw8god_fmtl');
    const h2 = sec.querySelector('h2');
    const btn = sec.querySelector('.tactile-btn') || sec.querySelector('a, button');
    const sRect = sec.getBoundingClientRect();
    const hRect = h2.getBoundingClientRect();
    const bRect = btn.getBoundingClientRect();
    return {
      secHeight: sRect.height,
      h2RelY: hRect.top - sRect.top,
      btnRelY: bRect.top - sRect.top,
    };
  });
  await liveDeskCtx.close();

  // Editor Desktop (1920x1080)
  const edDeskCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const edDeskPage = await edDeskCtx.newPage();
  await edDeskPage.addInitScript(() => {
    localStorage.setItem('admin_editor_experience_mode', 'pro');
  });
  await edDeskPage.goto('http://localhost:3000/es-ES/admin/homepage', { waitUntil: 'domcontentloaded' });
  await edDeskPage.waitForSelector('[data-simulator="true"]');
  await edDeskPage.waitForTimeout(2000);

  const heroEdDesk = await edDeskPage.$('[data-simulator="true"] section#sec_muzw8god_fmtl');
  await heroEdDesk.screenshot({ path: path.join(OUT_DIR, 'editor-hero-desktop-without-crop.png') });

  results.withoutCrop.desktop.editor = await edDeskPage.evaluate(() => {
    const scaleWrapper = document.querySelector('[data-canvas-scale]');
    const origZoom = scaleWrapper.style.zoom;
    scaleWrapper.style.transition = 'none';
    scaleWrapper.style.zoom = '1';
    scaleWrapper.style.transform = 'none';
    void scaleWrapper.offsetHeight;

    const sec = document.querySelector('[data-simulator="true"] section#sec_muzw8god_fmtl');
    const h2 = sec.querySelector('h2');
    const btn = sec.querySelector('.tactile-btn') || sec.querySelector('a, button');
    const sRect = sec.getBoundingClientRect();
    const hRect = h2.getBoundingClientRect();
    const bRect = btn.getBoundingClientRect();

    scaleWrapper.style.zoom = origZoom;

    return {
      secHeight: sRect.height,
      h2RelY: hRect.top - sRect.top,
      btnRelY: bRect.top - sRect.top,
    };
  });

  // Editor Mobile (toggle mobile)
  const mobToggle = await edDeskPage.$('button[title*="Móvil"], button[aria-label*="Móvil"]') ||
    await edDeskPage.$('button:has(svg.lucide-smartphone)');
  if (mobToggle) {
    await mobToggle.click();
    await edDeskPage.waitForTimeout(2000);
  }

  const heroEdMob = await edDeskPage.$('.builder-mobile-canvas section#sec_muzw8god_fmtl') ||
    await edDeskPage.$('section#sec_muzw8god_fmtl');
  await heroEdMob.screenshot({ path: path.join(OUT_DIR, 'editor-hero-mobile-without-crop.png') });

  results.withoutCrop.mobile.editor = await edDeskPage.evaluate(() => {
    const sec = document.querySelector('.builder-mobile-canvas section#sec_muzw8god_fmtl') ||
      document.querySelector('section#sec_muzw8god_fmtl');
    const scaleWrapper = sec?.closest('[data-canvas-scale]') || document.querySelector('[data-canvas-scale]');
    const origZoom = scaleWrapper?.style?.zoom;
    if (scaleWrapper) {
      scaleWrapper.style.transition = 'none';
      scaleWrapper.style.zoom = '1';
      scaleWrapper.style.transform = 'none';
      void scaleWrapper.offsetHeight;
    }

    const h2 = sec?.querySelector('h2');
    const btn = sec?.querySelector('.tactile-btn') || sec?.querySelector('a, button');
    const sRect = sec.getBoundingClientRect();
    const hRect = h2 ? h2.getBoundingClientRect() : null;
    const bRect = btn ? btn.getBoundingClientRect() : null;

    if (scaleWrapper && origZoom) scaleWrapper.style.zoom = origZoom;

    return {
      secHeight: sRect.height,
      h2RelY: hRect ? hRect.top - sRect.top : null,
      btnRelY: bRect ? bRect.top - sRect.top : null,
    };
  });
  await edDeskCtx.close();

  // Live Mobile (390x844)
  const liveMobCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const liveMobPage = await liveMobCtx.newPage();
  await liveMobPage.goto('http://localhost:3000/es-ES', { waitUntil: 'domcontentloaded' });
  await liveMobPage.waitForSelector('section#sec_muzw8god_fmtl');
  await liveMobPage.waitForTimeout(1500);

  const heroLiveMob = await liveMobPage.$('section#sec_muzw8god_fmtl');
  await heroLiveMob.screenshot({ path: path.join(OUT_DIR, 'live-hero-mobile-without-crop.png') });

  results.withoutCrop.mobile.live = await liveMobPage.evaluate(() => {
    const sec = document.querySelector('section#sec_muzw8god_fmtl');
    const h2 = sec.querySelector('h2');
    const btn = sec.querySelector('.tactile-btn') || sec.querySelector('a, button');
    const sRect = sec.getBoundingClientRect();
    const hRect = h2.getBoundingClientRect();
    const bRect = btn.getBoundingClientRect();
    return {
      secHeight: sRect.height,
      h2RelY: hRect.top - sRect.top,
      btnRelY: bRect.top - sRect.top,
    };
  });
  await liveMobCtx.close();

  // -----------------------------------------------------------------
  // 2. CON RECORTE ACTIVO (APLICANDO RECORTE DINÁMICO)
  // -----------------------------------------------------------------
  console.log('\n[2/4] Aplicando recorte de prueba por viewport...');
  const sampleCropDesktop = {
    percentCrop: { x: 12, y: 8, width: 75, height: 65 },
    crop: { x: 0, y: 0 },
    zoom: 1.25,
    aspect: 1536 / 860,
  };
  const sampleCropMobile = {
    percentCrop: { x: 18, y: 12, width: 64, height: 72 },
    crop: { x: 0, y: 0 },
    zoom: 1.35,
    aspect: 390 / 580,
  };

  // Live Desktop CON RECORTE
  const liveDeskCropCtx = await browser.newContext({ viewport: { width: 1536, height: 900 } });
  const liveDeskCropPage = await liveDeskCropCtx.newPage();
  await liveDeskCropPage.goto('http://localhost:3000/es-ES', { waitUntil: 'domcontentloaded' });
  await liveDeskCropPage.waitForSelector('section#sec_muzw8god_fmtl');
  await liveDeskCropPage.waitForTimeout(1000);

  // Apply crop styles on client
  await liveDeskCropPage.evaluate((crop) => {
    const sec = document.querySelector('section#sec_muzw8god_fmtl');
    const img = sec.querySelector('img.bg-image-responsive') || sec.querySelector('img');
    const { x, y, width, height } = crop.percentCrop;
    const scaleW = `${(100 / width) * 100}%`;
    const scaleH = `${(100 / height) * 100}%`;
    const left = `${-(x / width) * 100}%`;
    const top = `${-(y / height) * 100}%`;

    img.classList.add('has-image-crop');
    img.style.position = 'absolute';
    img.style.width = scaleW;
    img.style.height = scaleH;
    img.style.left = left;
    img.style.top = top;
    img.style.objectFit = 'fill';
  }, sampleCropDesktop);

  const heroLiveDeskCrop = await liveDeskCropPage.$('section#sec_muzw8god_fmtl');
  await heroLiveDeskCrop.screenshot({ path: path.join(OUT_DIR, 'live-hero-desktop-with-crop.png') });

  results.withCrop.desktop.live = await liveDeskCropPage.evaluate(() => {
    const sec = document.querySelector('section#sec_muzw8god_fmtl');
    const h2 = sec.querySelector('h2');
    const btn = sec.querySelector('.tactile-btn') || sec.querySelector('a, button');
    const sRect = sec.getBoundingClientRect();
    const hRect = h2.getBoundingClientRect();
    const bRect = btn.getBoundingClientRect();
    return {
      secHeight: sRect.height,
      h2RelY: hRect.top - sRect.top,
      btnRelY: bRect.top - sRect.top,
    };
  });
  await liveDeskCropCtx.close();

  // Editor Desktop CON RECORTE
  const edDeskCropCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const edDeskCropPage = await edDeskCropCtx.newPage();
  await edDeskCropPage.addInitScript(() => {
    localStorage.setItem('admin_editor_experience_mode', 'pro');
  });
  await edDeskCropPage.goto('http://localhost:3000/es-ES/admin/homepage', { waitUntil: 'domcontentloaded' });
  await edDeskCropPage.waitForSelector('[data-simulator="true"]');
  await edDeskCropPage.waitForTimeout(2000);

  // Apply crop styles on client in editor
  await edDeskCropPage.evaluate((crop) => {
    const sec = document.querySelector('[data-simulator="true"] section#sec_muzw8god_fmtl');
    const img = sec.querySelector('img.bg-image-responsive') || sec.querySelector('img');
    const { x, y, width, height } = crop.percentCrop;
    const scaleW = `${(100 / width) * 100}%`;
    const scaleH = `${(100 / height) * 100}%`;
    const left = `${-(x / width) * 100}%`;
    const top = `${-(y / height) * 100}%`;

    img.classList.add('has-image-crop');
    img.style.position = 'absolute';
    img.style.width = scaleW;
    img.style.height = scaleH;
    img.style.left = left;
    img.style.top = top;
    img.style.objectFit = 'fill';
  }, sampleCropDesktop);

  const heroEdDeskCrop = await edDeskCropPage.$('[data-simulator="true"] section#sec_muzw8god_fmtl');
  await heroEdDeskCrop.screenshot({ path: path.join(OUT_DIR, 'editor-hero-desktop-with-crop.png') });

  results.withCrop.desktop.editor = await edDeskCropPage.evaluate(() => {
    const scaleWrapper = document.querySelector('[data-canvas-scale]');
    const origZoom = scaleWrapper.style.zoom;
    scaleWrapper.style.transition = 'none';
    scaleWrapper.style.zoom = '1';
    scaleWrapper.style.transform = 'none';
    void scaleWrapper.offsetHeight;

    const sec = document.querySelector('[data-simulator="true"] section#sec_muzw8god_fmtl');
    const h2 = sec.querySelector('h2');
    const btn = sec.querySelector('.tactile-btn') || sec.querySelector('a, button');
    const sRect = sec.getBoundingClientRect();
    const hRect = h2.getBoundingClientRect();
    const bRect = btn.getBoundingClientRect();

    scaleWrapper.style.zoom = origZoom;

    return {
      secHeight: sRect.height,
      h2RelY: hRect.top - sRect.top,
      btnRelY: bRect.top - sRect.top,
    };
  });

  // Editor Mobile CON RECORTE
  const mobToggleCrop = await edDeskCropPage.$('button[title*="Móvil"], button[aria-label*="Móvil"]') ||
    await edDeskCropPage.$('button:has(svg.lucide-smartphone)');
  if (mobToggleCrop) {
    await mobToggleCrop.click();
    await edDeskCropPage.waitForTimeout(2000);
  }

  await edDeskCropPage.evaluate((crop) => {
    const sec = document.querySelector('.builder-mobile-canvas section#sec_muzw8god_fmtl') ||
      document.querySelector('section#sec_muzw8god_fmtl');
    const img = sec?.querySelector('img.bg-image-responsive') || sec?.querySelector('img');
    if (!img) return;
    const { x, y, width, height } = crop.percentCrop;
    const scaleW = `${(100 / width) * 100}%`;
    const scaleH = `${(100 / height) * 100}%`;
    const left = `${-(x / width) * 100}%`;
    const top = `${-(y / height) * 100}%`;

    img.classList.add('has-image-crop');
    img.style.position = 'absolute';
    img.style.width = scaleW;
    img.style.height = scaleH;
    img.style.left = left;
    img.style.top = top;
    img.style.objectFit = 'fill';
  }, sampleCropMobile);

  const heroEdMobCrop = await edDeskCropPage.$('.builder-mobile-canvas section#sec_muzw8god_fmtl') ||
    await edDeskCropPage.$('section#sec_muzw8god_fmtl');
  await heroEdMobCrop.screenshot({ path: path.join(OUT_DIR, 'editor-hero-mobile-with-crop.png') });

  results.withCrop.mobile.editor = await edDeskCropPage.evaluate(() => {
    const sec = document.querySelector('.builder-mobile-canvas section#sec_muzw8god_fmtl') ||
      document.querySelector('section#sec_muzw8god_fmtl');
    const scaleWrapper = sec?.closest('[data-canvas-scale]') || document.querySelector('[data-canvas-scale]');
    const origZoom = scaleWrapper?.style?.zoom;
    if (scaleWrapper) {
      scaleWrapper.style.transition = 'none';
      scaleWrapper.style.zoom = '1';
      scaleWrapper.style.transform = 'none';
      void scaleWrapper.offsetHeight;
    }

    const h2 = sec?.querySelector('h2');
    const btn = sec?.querySelector('.tactile-btn') || sec?.querySelector('a, button');
    const sRect = sec.getBoundingClientRect();
    const hRect = h2 ? h2.getBoundingClientRect() : null;
    const bRect = btn ? btn.getBoundingClientRect() : null;

    if (scaleWrapper && origZoom) scaleWrapper.style.zoom = origZoom;

    return {
      secHeight: sRect.height,
      h2RelY: hRect ? hRect.top - sRect.top : null,
      btnRelY: bRect ? bRect.top - sRect.top : null,
    };
  });
  await edDeskCropCtx.close();

  // Live Mobile CON RECORTE
  const liveMobCropCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const liveMobCropPage = await liveMobCropCtx.newPage();
  await liveMobCropPage.goto('http://localhost:3000/es-ES', { waitUntil: 'domcontentloaded' });
  await liveMobCropPage.waitForSelector('section#sec_muzw8god_fmtl');
  await liveMobCropPage.waitForTimeout(1000);

  await liveMobCropPage.evaluate((crop) => {
    const sec = document.querySelector('section#sec_muzw8god_fmtl');
    const img = sec?.querySelector('img.bg-image-responsive') || sec?.querySelector('img');
    if (!img) return;
    const { x, y, width, height } = crop.percentCrop;
    const scaleW = `${(100 / width) * 100}%`;
    const scaleH = `${(100 / height) * 100}%`;
    const left = `${-(x / width) * 100}%`;
    const top = `${-(y / height) * 100}%`;

    img.classList.add('has-image-crop');
    img.style.position = 'absolute';
    img.style.width = scaleW;
    img.style.height = scaleH;
    img.style.left = left;
    img.style.top = top;
    img.style.objectFit = 'fill';
  }, sampleCropMobile);

  const heroLiveMobCrop = await liveMobCropPage.$('section#sec_muzw8god_fmtl');
  await heroLiveMobCrop.screenshot({ path: path.join(OUT_DIR, 'live-hero-mobile-with-crop.png') });

  results.withCrop.mobile.live = await liveMobCropPage.evaluate(() => {
    const sec = document.querySelector('section#sec_muzw8god_fmtl');
    const h2 = sec.querySelector('h2');
    const btn = sec.querySelector('.tactile-btn') || sec.querySelector('a, button');
    const sRect = sec.getBoundingClientRect();
    const hRect = h2.getBoundingClientRect();
    const bRect = btn.getBoundingClientRect();
    return {
      secHeight: sRect.height,
      h2RelY: hRect.top - sRect.top,
      btnRelY: bRect.top - sRect.top,
    };
  });
  await liveMobCropCtx.close();

  await browser.close();

  // -----------------------------------------------------------------
  // INFORME FINAL DE COMPARACIÓN EXACTA
  // -----------------------------------------------------------------
  console.log('\n======================================================');
  console.log('       RESULTADOS FASE 2: CON RECORTE VS SIN RECORTE  ');
  console.log('======================================================');

  console.log('\n--- 1. DESKTOP SIN RECORTE ---');
  const dNoLive = results.withoutCrop.desktop.live;
  const dNoEd = results.withoutCrop.desktop.editor;
  console.log(`Sección Alto:      Live = ${dNoLive.secHeight}px | Editor = ${dNoEd.secHeight}px | Delta = ${Math.abs(dNoEd.secHeight - dNoLive.secHeight).toFixed(4)}px`);
  console.log(`Texto Hero Y:      Live = ${dNoLive.h2RelY}px | Editor = ${dNoEd.h2RelY}px | Delta = ${Math.abs(dNoEd.h2RelY - dNoLive.h2RelY).toFixed(4)}px`);
  console.log(`Botón Hero Y:      Live = ${dNoLive.btnRelY}px | Editor = ${dNoEd.btnRelY}px | Delta = ${Math.abs(dNoEd.btnRelY - dNoLive.btnRelY).toFixed(4)}px`);

  console.log('\n--- 2. DESKTOP CON RECORTE ---');
  const dCropLive = results.withCrop.desktop.live;
  const dCropEd = results.withCrop.desktop.editor;
  console.log(`Sección Alto:      Live = ${dCropLive.secHeight}px | Editor = ${dCropEd.secHeight}px | Delta = ${Math.abs(dCropEd.secHeight - dCropLive.secHeight).toFixed(4)}px`);
  console.log(`Texto Hero Y:      Live = ${dCropLive.h2RelY}px | Editor = ${dCropEd.h2RelY}px | Delta = ${Math.abs(dCropEd.h2RelY - dCropLive.h2RelY).toFixed(4)}px`);
  console.log(`Botón Hero Y:      Live = ${dCropLive.btnRelY}px | Editor = ${dCropEd.btnRelY}px | Delta = ${Math.abs(dCropEd.btnRelY - dCropLive.btnRelY).toFixed(4)}px`);

  console.log('\n--- 3. MOBILE SIN RECORTE ---');
  const mNoLive = results.withoutCrop.mobile.live;
  const mNoEd = results.withoutCrop.mobile.editor;
  console.log(`Sección Alto:      Live = ${mNoLive.secHeight}px | Editor = ${mNoEd.secHeight}px | Delta = ${Math.abs(mNoEd.secHeight - mNoLive.secHeight).toFixed(4)}px`);
  console.log(`Texto Hero Y:      Live = ${mNoLive.h2RelY}px | Editor = ${mNoEd.h2RelY}px | Delta = ${Math.abs(mNoEd.h2RelY - mNoLive.h2RelY).toFixed(4)}px`);
  console.log(`Botón Hero Y:      Live = ${mNoLive.btnRelY}px | Editor = ${mNoEd.btnRelY}px | Delta = ${Math.abs(mNoEd.btnRelY - mNoLive.btnRelY).toFixed(4)}px`);

  console.log('\n--- 4. MOBILE CON RECORTE ---');
  const mCropLive = results.withCrop.mobile.live;
  const mCropEd = results.withCrop.mobile.editor;
  console.log(`Sección Alto:      Live = ${mCropLive.secHeight}px | Editor = ${mCropEd.secHeight}px | Delta = ${Math.abs(mCropEd.secHeight - mCropLive.secHeight).toFixed(4)}px`);
  console.log(`Texto Hero Y:      Live = ${mCropLive.h2RelY}px | Editor = ${mCropEd.h2RelY}px | Delta = ${Math.abs(mCropEd.h2RelY - mCropLive.h2RelY).toFixed(4)}px`);
  console.log(`Botón Hero Y:      Live = ${mCropLive.btnRelY}px | Editor = ${mCropEd.btnRelY}px | Delta = ${Math.abs(mCropEd.btnRelY - mCropLive.btnRelY).toFixed(4)}px`);

  fs.writeFileSync('screenshots/fase2/results-summary.json', JSON.stringify(results, null, 2), 'utf8');
  console.log('\nCapturas y resultados de Fase 2 guardados en ./screenshots/fase2/');
}

runFase2Verification().catch(err => {
  console.error('Error en verificación Fase 2:', err);
  process.exit(1);
});
