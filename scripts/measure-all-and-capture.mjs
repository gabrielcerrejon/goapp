import { chromium } from 'playwright-core';
import fs from 'fs';
import path from 'path';

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SCREENSHOTS_DIR = path.resolve('screenshots');

if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

async function runFullComparison() {
  console.log('=== MEDICIÓN Y CAPTURA COMPLETA (DESKTOP + MOBILE) ===');
  const browser = await chromium.launch({
    executablePath: EDGE_PATH,
    headless: true,
  });

  const results = {
    desktop: {},
    mobile: {},
  };

  // ----------------------------------------------------
  // 1. DESKTOP: LIVE STOREFRONT (1536 x 900)
  // ----------------------------------------------------
  console.log('\n[1/4] Midiendo Live Storefront Desktop (1536x900)...');
  const liveDeskCtx = await browser.newContext({ viewport: { width: 1536, height: 900 } });
  const liveDeskPage = await liveDeskCtx.newPage();
  await liveDeskPage.goto('http://localhost:3000/es-ES', { waitUntil: 'domcontentloaded' });
  await liveDeskPage.waitForSelector('section#sec_muzw8god_fmtl');
  await liveDeskPage.waitForTimeout(2000);

  // Take screenshot of hero
  const liveHeroEl = await liveDeskPage.$('section#sec_muzw8god_fmtl');
  if (liveHeroEl) {
    await liveHeroEl.screenshot({ path: path.join(SCREENSHOTS_DIR, 'live-hero-desktop.png') });
  }

  results.desktop.live = await liveDeskPage.evaluate(() => {
    const header = document.querySelector('header');
    const sec = document.querySelector('section#sec_muzw8god_fmtl');
    const h2 = sec?.querySelector('h2');
    const btn = sec?.querySelector('.tactile-btn') || sec?.querySelector('a, button');
    const bgImg = sec?.querySelector('img.bg-image-responsive') || sec?.querySelector('img');

    const sRect = sec.getBoundingClientRect();
    const hRect = h2 ? h2.getBoundingClientRect() : null;
    const bRect = btn ? btn.getBoundingClientRect() : null;
    const sStyle = window.getComputedStyle(sec);
    const hStyle = h2 ? window.getComputedStyle(h2) : null;
    const imgStyle = bgImg ? window.getComputedStyle(bgImg) : null;

    return {
      headerHeight: header ? header.getBoundingClientRect().height : null,
      section: {
        width: sRect.width,
        height: sRect.height,
        paddingTop: sStyle.paddingTop,
        paddingBottom: sStyle.paddingBottom,
        minHeight: sStyle.minHeight,
      },
      heading: {
        topRelativeToSection: hRect ? (hRect.top - sRect.top) : null,
        leftRelativeToSection: hRect ? (hRect.left - sRect.left) : null,
        width: hRect ? hRect.width : null,
        height: hRect ? hRect.height : null,
        transform: hStyle ? hStyle.transform : null,
        fontSize: hStyle ? hStyle.fontSize : null,
      },
      button: {
        topRelativeToSection: bRect ? (bRect.top - sRect.top) : null,
        leftRelativeToSection: bRect ? (bRect.left - sRect.left) : null,
      },
      bgImage: {
        objectPosition: imgStyle ? imgStyle.objectPosition : null,
        objectFit: imgStyle ? imgStyle.objectFit : null,
      }
    };
  });
  await liveDeskCtx.close();

  // ----------------------------------------------------
  // 2. DESKTOP: EDITOR (1536 x 900)
  // ----------------------------------------------------
  console.log('\n[2/4] Midiendo Editor Desktop (1536x900)...');
  const edDeskCtx = await browser.newContext({ viewport: { width: 1536, height: 900 } });
  const edDeskPage = await edDeskCtx.newPage();
  await edDeskPage.addInitScript(() => {
    localStorage.setItem('admin_editor_experience_mode', 'pro');
  });
  await edDeskPage.goto('http://localhost:3000/es-ES/admin/homepage', { waitUntil: 'domcontentloaded' });
  await edDeskPage.waitForSelector('[data-simulator="true"]');
  await edDeskPage.waitForTimeout(2500);

  // Take screenshot of editor hero inside mockup
  const edHeroEl = await edDeskPage.$('[data-simulator="true"] section#sec_muzw8god_fmtl');
  if (edHeroEl) {
    await edHeroEl.screenshot({ path: path.join(SCREENSHOTS_DIR, 'editor-hero-desktop.png') });
  }

  results.desktop.editor = await edDeskPage.evaluate(() => {
    const sim = document.querySelector('[data-simulator="true"]');
    const header = sim?.querySelector('header');
    const sec = sim?.querySelector('section#sec_muzw8god_fmtl');
    const h2 = sec?.querySelector('h2');
    const btn = sec?.querySelector('.tactile-btn') || sec?.querySelector('a, button');
    const bgImg = sec?.querySelector('img.bg-image-responsive') || sec?.querySelector('img');
    const scaleWrapper = document.querySelector('[data-canvas-scale]');

    const scaleAttr = scaleWrapper ? parseFloat(scaleWrapper.getAttribute('data-canvas-scale')) : 1;
    const sRect = sec ? sec.getBoundingClientRect() : null;
    const hRect = h2 ? h2.getBoundingClientRect() : null;
    const bRect = btn ? btn.getBoundingClientRect() : null;

    const sStyle = sec ? window.getComputedStyle(sec) : null;
    const hStyle = h2 ? window.getComputedStyle(h2) : null;
    const imgStyle = bgImg ? window.getComputedStyle(bgImg) : null;

    // Physical difference divided by scaleAttr gives unscaled DOM coordinates
    return {
      scale: scaleAttr,
      headerHeight: header ? (header.getBoundingClientRect().height / scaleAttr) : null,
      section: {
        width: sec.offsetWidth,
        height: sec.offsetHeight,
        paddingTop: sStyle.paddingTop,
        paddingBottom: sStyle.paddingBottom,
        minHeight: sStyle.minHeight,
      },
      heading: {
        topRelativeToSection: hRect && sRect ? ((hRect.top - sRect.top) / scaleAttr) : null,
        leftRelativeToSection: hRect && sRect ? ((hRect.left - sRect.left) / scaleAttr) : null,
        width: h2.offsetWidth,
        height: h2.offsetHeight,
        transform: hStyle ? hStyle.transform : null,
        fontSize: hStyle ? hStyle.fontSize : null,
      },
      button: {
        topRelativeToSection: bRect && sRect ? ((bRect.top - sRect.top) / scaleAttr) : null,
        leftRelativeToSection: bRect && sRect ? ((bRect.left - sRect.left) / scaleAttr) : null,
      },
      bgImage: {
        objectPosition: imgStyle ? imgStyle.objectPosition : null,
        objectFit: imgStyle ? imgStyle.objectFit : null,
      }
    };
  });

  // ----------------------------------------------------
  // 3. MOBILE: EDITOR (switch viewport in editor)
  // ----------------------------------------------------
  console.log('\n[3/4] Midiendo Editor Mobile (RealisticPhone)...');
  // Click the mobile button in editor toolbar
  const mobileToggleBtn = await edDeskPage.$('button[title*="Móvil"], button[aria-label*="Móvil"], button:has-text("Móvil")') ||
    await edDeskPage.$('button:has(svg.lucide-smartphone)');
  if (mobileToggleBtn) {
    await mobileToggleBtn.click();
    await edDeskPage.waitForTimeout(2000);
  }

  // Screenshot editor mobile
  const edHeroMobileEl = await edDeskPage.$('.builder-mobile-canvas section#sec_muzw8god_fmtl') ||
    await edDeskPage.$('section#sec_muzw8god_fmtl');
  if (edHeroMobileEl) {
    await edHeroMobileEl.screenshot({ path: path.join(SCREENSHOTS_DIR, 'editor-hero-mobile.png') });
  }

  results.mobile.editor = await edDeskPage.evaluate(() => {
    const sec = document.querySelector('.builder-mobile-canvas section#sec_muzw8god_fmtl') ||
      document.querySelector('section#sec_muzw8god_fmtl');
    const header = sec?.closest('.builder-mobile-canvas')?.querySelector('header') || document.querySelector('header');
    const h2 = sec?.querySelector('h2');
    const btn = sec?.querySelector('.tactile-btn') || sec?.querySelector('a, button');
    const bgImg = sec?.querySelector('img.bg-image-responsive') || sec?.querySelector('img');
    const scaleWrapper = sec?.closest('[data-canvas-scale]') || document.querySelector('[data-canvas-scale]');

    const scaleAttr = scaleWrapper ? parseFloat(scaleWrapper.getAttribute('data-canvas-scale')) : 1;
    const sRect = sec ? sec.getBoundingClientRect() : null;
    const hRect = h2 ? h2.getBoundingClientRect() : null;
    const bRect = btn ? btn.getBoundingClientRect() : null;

    const sStyle = sec ? window.getComputedStyle(sec) : null;
    const hStyle = h2 ? window.getComputedStyle(h2) : null;
    const imgStyle = bgImg ? window.getComputedStyle(bgImg) : null;

    return {
      scale: scaleAttr,
      headerHeight: header ? (header.getBoundingClientRect().height / scaleAttr) : null,
      section: {
        width: sec.offsetWidth,
        height: sec.offsetHeight,
        paddingTop: sStyle.paddingTop,
        paddingBottom: sStyle.paddingBottom,
        minHeight: sStyle.minHeight,
      },
      heading: {
        topRelativeToSection: hRect && sRect ? ((hRect.top - sRect.top) / scaleAttr) : null,
        leftRelativeToSection: hRect && sRect ? ((hRect.left - sRect.left) / scaleAttr) : null,
        width: h2 ? h2.offsetWidth : null,
        height: h2 ? h2.offsetHeight : null,
        transform: hStyle ? hStyle.transform : null,
      },
      button: {
        topRelativeToSection: bRect && sRect ? ((bRect.top - sRect.top) / scaleAttr) : null,
        leftRelativeToSection: bRect && sRect ? ((bRect.left - sRect.left) / scaleAttr) : null,
      },
      bgImage: {
        objectPosition: imgStyle ? imgStyle.objectPosition : null,
        objectFit: imgStyle ? imgStyle.objectFit : null,
      }
    };
  });
  await edDeskCtx.close();

  // ----------------------------------------------------
  // 4. MOBILE: LIVE STOREFRONT (390 x 844)
  // ----------------------------------------------------
  console.log('\n[4/4] Midiendo Live Storefront Mobile (390x844)...');
  const liveMobCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const liveMobPage = await liveMobCtx.newPage();
  await liveMobPage.goto('http://localhost:3000/es-ES', { waitUntil: 'domcontentloaded' });
  await liveMobPage.waitForSelector('section#sec_muzw8god_fmtl');
  await liveMobPage.waitForTimeout(2000);

  const liveHeroMobileEl = await liveMobPage.$('section#sec_muzw8god_fmtl');
  if (liveHeroMobileEl) {
    await liveHeroMobileEl.screenshot({ path: path.join(SCREENSHOTS_DIR, 'live-hero-mobile.png') });
  }

  results.mobile.live = await liveMobPage.evaluate(() => {
    const header = document.querySelector('header');
    const sec = document.querySelector('section#sec_muzw8god_fmtl');
    const h2 = sec?.querySelector('h2');
    const btn = sec?.querySelector('.tactile-btn') || sec?.querySelector('a, button');
    const bgImg = sec?.querySelector('img.bg-image-responsive') || sec?.querySelector('img');

    const sRect = sec.getBoundingClientRect();
    const hRect = h2 ? h2.getBoundingClientRect() : null;
    const bRect = btn ? btn.getBoundingClientRect() : null;
    const sStyle = window.getComputedStyle(sec);
    const hStyle = h2 ? window.getComputedStyle(h2) : null;
    const imgStyle = bgImg ? window.getComputedStyle(bgImg) : null;

    return {
      headerHeight: header ? header.getBoundingClientRect().height : null,
      section: {
        width: sRect.width,
        height: sRect.height,
        paddingTop: sStyle.paddingTop,
        paddingBottom: sStyle.paddingBottom,
        minHeight: sStyle.minHeight,
      },
      heading: {
        topRelativeToSection: hRect ? (hRect.top - sRect.top) : null,
        leftRelativeToSection: hRect ? (hRect.left - sRect.left) : null,
        width: hRect ? hRect.width : null,
        height: hRect ? hRect.height : null,
        transform: hStyle ? hStyle.transform : null,
      },
      button: {
        topRelativeToSection: bRect ? (bRect.top - sRect.top) : null,
        leftRelativeToSection: bRect ? (bRect.left - sRect.left) : null,
      },
      bgImage: {
        objectPosition: imgStyle ? imgStyle.objectPosition : null,
        objectFit: imgStyle ? imgStyle.objectFit : null,
      }
    };
  });
  await liveMobCtx.close();

  await browser.close();

  // ----------------------------------------------------
  // COMPARATIVA DETALLADA
  // ----------------------------------------------------
  console.log('\n======================================================');
  console.log('           RESULTADOS DE COMPARACIÓN EXACTA           ');
  console.log('======================================================');

  console.log('\n--- 1. DESKTOP (1536 px) ---');
  const dLive = results.desktop.live;
  const dEd = results.desktop.editor;
  console.log(`Sección Alto:      Live = ${dLive?.section?.height}px  |  Editor = ${dEd?.section?.height}px  |  Delta = ${((dEd?.section?.height || 0) - (dLive?.section?.height || 0)).toFixed(2)}px`);
  console.log(`Sección minHeight: Live = ${dLive?.section?.minHeight}  |  Editor = ${dEd?.section?.minHeight}`);
  console.log(`Sección paddingTop:Live = ${dLive?.section?.paddingTop}  |  Editor = ${dEd?.section?.paddingTop}`);
  console.log(`Texto Hero Y (rel):Live = ${dLive?.heading?.topRelativeToSection?.toFixed(2)}px  |  Editor = ${dEd?.heading?.topRelativeToSection?.toFixed(2)}px  |  Delta = ${((dEd?.heading?.topRelativeToSection || 0) - (dLive?.heading?.topRelativeToSection || 0)).toFixed(2)}px`);
  console.log(`Botón Hero Y (rel):Live = ${dLive?.button?.topRelativeToSection?.toFixed(2)}px  |  Editor = ${dEd?.button?.topRelativeToSection?.toFixed(2)}px  |  Delta = ${((dEd?.button?.topRelativeToSection || 0) - (dLive?.button?.topRelativeToSection || 0)).toFixed(2)}px`);
  console.log(`Bg Image Obj-Pos:  Live = ${dLive?.bgImage?.objectPosition}  |  Editor = ${dEd?.bgImage?.objectPosition}`);

  console.log('\n--- 2. MOBILE (390 px) ---');
  const mLive = results.mobile.live;
  const mEd = results.mobile.editor;
  console.log(`Sección Alto:      Live = ${mLive?.section?.height}px  |  Editor = ${mEd?.section?.height}px  |  Delta = ${((mEd?.section?.height || 0) - (mLive?.section?.height || 0)).toFixed(2)}px`);
  console.log(`Sección minHeight: Live = ${mLive?.section?.minHeight}  |  Editor = ${mEd?.section?.minHeight}`);
  console.log(`Sección paddingTop:Live = ${mLive?.section?.paddingTop}  |  Editor = ${mEd?.section?.paddingTop}`);
  console.log(`Texto Hero Y (rel):Live = ${mLive?.heading?.topRelativeToSection?.toFixed(2)}px  |  Editor = ${mEd?.heading?.topRelativeToSection?.toFixed(2)}px  |  Delta = ${((mEd?.heading?.topRelativeToSection || 0) - (mLive?.heading?.topRelativeToSection || 0)).toFixed(2)}px`);
  console.log(`Botón Hero Y (rel):Live = ${mLive?.button?.topRelativeToSection?.toFixed(2)}px  |  Editor = ${mEd?.button?.topRelativeToSection?.toFixed(2)}px  |  Delta = ${((mEd?.button?.topRelativeToSection || 0) - (mLive?.button?.topRelativeToSection || 0)).toFixed(2)}px`);
  console.log(`Bg Image Obj-Pos:  Live = ${mLive?.bgImage?.objectPosition}  |  Editor = ${mEd?.bgImage?.objectPosition}`);

  fs.writeFileSync('screenshots/comparison-results.json', JSON.stringify(results, null, 2), 'utf8');
  console.log('\nCapturas y resultados guardados en ./screenshots/');
}

runFullComparison().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
