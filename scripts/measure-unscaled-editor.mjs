import { chromium } from 'playwright-core';

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

async function testUnscaled() {
  const browser = await chromium.launch({ executablePath: EDGE_PATH, headless: true });

  // 1. DESKTOP LIVE at 1536 width
  const liveCtx = await browser.newContext({ viewport: { width: 1536, height: 900 } });
  const livePage = await liveCtx.newPage();
  await livePage.goto('http://localhost:3000/es-ES', { waitUntil: 'domcontentloaded' });
  await livePage.waitForSelector('section#sec_muzw8god_fmtl');
  await livePage.waitForTimeout(1000);

  const live = await livePage.evaluate(() => {
    const sec = document.querySelector('section#sec_muzw8god_fmtl');
    const h2 = sec.querySelector('h2');
    const btn = sec.querySelector('.tactile-btn') || sec.querySelector('a, button');
    const sRect = sec.getBoundingClientRect();
    const hRect = h2.getBoundingClientRect();
    const bRect = btn.getBoundingClientRect();
    return {
      secTop: sRect.top,
      secHeight: sRect.height,
      h2RelY: hRect.top - sRect.top,
      btnRelY: bRect.top - sRect.top,
    };
  });

  // 2. DESKTOP EDITOR with zoom: 1 (unscaled)
  const edCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const edPage = await edCtx.newPage();
  await edPage.addInitScript(() => {
    localStorage.setItem('admin_editor_experience_mode', 'pro');
  });
  await edPage.goto('http://localhost:3000/es-ES/admin/homepage', { waitUntil: 'domcontentloaded' });
  await edPage.waitForSelector('[data-simulator="true"]');
  await edPage.waitForTimeout(2000);

  const editorUnscaled = await edPage.evaluate(async () => {
    const scaleWrapper = document.querySelector('[data-canvas-scale]');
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

    return {
      secTop: sRect.top,
      secHeight: sRect.height,
      h2RelY: hRect.top - sRect.top,
      btnRelY: bRect.top - sRect.top,
    };
  });

  // 3. MOBILE LIVE (390 x 844)
  const liveMobCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const liveMobPage = await liveMobCtx.newPage();
  await liveMobPage.goto('http://localhost:3000/es-ES', { waitUntil: 'domcontentloaded' });
  await liveMobPage.waitForSelector('section#sec_muzw8god_fmtl');
  await liveMobPage.waitForTimeout(1000);

  const liveMob = await liveMobPage.evaluate(() => {
    const sec = document.querySelector('section#sec_muzw8god_fmtl');
    const h2 = sec.querySelector('h2');
    const btn = sec.querySelector('.tactile-btn') || sec.querySelector('a, button');
    const sRect = sec.getBoundingClientRect();
    const hRect = h2.getBoundingClientRect();
    const bRect = btn.getBoundingClientRect();
    return {
      secTop: sRect.top,
      secHeight: sRect.height,
      h2RelY: hRect.top - sRect.top,
      btnRelY: bRect.top - sRect.top,
    };
  });

  // 4. MOBILE EDITOR (toggle mobile and force zoom 1)
  const mobileToggleBtn = await edPage.$('button[title*="Móvil"], button[aria-label*="Móvil"]') ||
    await edPage.$('button:has(svg.lucide-smartphone)');
  if (mobileToggleBtn) {
    await mobileToggleBtn.click();
    await edPage.waitForTimeout(2000);
  }

  const editorMobUnscaled = await edPage.evaluate(async () => {
    const sec = document.querySelector('.builder-mobile-canvas section#sec_muzw8god_fmtl') ||
      document.querySelector('section#sec_muzw8god_fmtl');
    const scaleWrapper = sec?.closest('[data-canvas-scale]') || document.querySelector('[data-canvas-scale]');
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

    return {
      secTop: sRect.top,
      secHeight: sRect.height,
      h2RelY: hRect ? hRect.top - sRect.top : null,
      btnRelY: bRect ? bRect.top - sRect.top : null,
    };
  });

  console.log('=== RESULTADOS EXACTOS AL 100% (SIN ESCALA) ===');
  console.log('\n--- DESKTOP (1536 px) ---');
  console.log('LIVE:  ', JSON.stringify(live));
  console.log('EDITOR:', JSON.stringify(editorUnscaled));
  console.log('DELTA H2 Rel Y:   ', Math.abs(editorUnscaled.h2RelY - live.h2RelY).toFixed(4), 'px');
  console.log('DELTA Btn Rel Y:  ', Math.abs(editorUnscaled.btnRelY - live.btnRelY).toFixed(4), 'px');
  console.log('DELTA Sec Height: ', Math.abs(editorUnscaled.secHeight - live.secHeight).toFixed(4), 'px');

  console.log('\n--- MOBILE (390 px) ---');
  console.log('LIVE:  ', JSON.stringify(liveMob));
  console.log('EDITOR:', JSON.stringify(editorMobUnscaled));
  console.log('DELTA H2 Rel Y:   ', Math.abs(editorMobUnscaled.h2RelY - liveMob.h2RelY).toFixed(4), 'px');
  console.log('DELTA Btn Rel Y:  ', Math.abs(editorMobUnscaled.btnRelY - liveMob.btnRelY).toFixed(4), 'px');
  console.log('DELTA Sec Height: ', Math.abs(editorMobUnscaled.secHeight - liveMob.secHeight).toFixed(4), 'px');

  await browser.close();
}

testUnscaled().catch(console.error);
