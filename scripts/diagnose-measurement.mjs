import { chromium } from 'playwright-core';
import fs from 'fs';

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

async function runDiagnosis() {
  console.log('--- INICIANDO MEDICIÓN DIAGNÓSTICA (PASO 0) ---');
  const browser = await chromium.launch({
    executablePath: EDGE_PATH,
    headless: true,
  });

  const VIEWPORT_WIDTH = 1536;
  const VIEWPORT_HEIGHT = 900;

  // ================= 1. MEDICIÓN DE LA WEB PÚBLICA =================
  console.log(`\n1. Midiendo Tienda Pública en http://localhost:3000/es-ES (${VIEWPORT_WIDTH}x${VIEWPORT_HEIGHT})...`);
  const liveContext = await browser.newContext({
    viewport: { width: VIEWPORT_WIDTH, height: VIEWPORT_HEIGHT },
  });
  const livePage = await liveContext.newPage();
  await livePage.goto('http://localhost:3000/es-ES', { waitUntil: 'domcontentloaded' });
  await livePage.waitForSelector('section');
  await livePage.waitForTimeout(2000);

  const liveMeasurements = await livePage.evaluate(() => {
    const header = document.querySelector('header');
    const section = document.querySelector('section#sec_muzw8god_fmtl') || document.querySelector('section');
    const heading = document.querySelector('#el_mvgoxjr6_go9x') || section?.querySelector('h2');
    const container = heading?.closest('.mx-auto') || section?.querySelector('.mx-auto') || section?.querySelector('[class*="max-w-"]');
    const button = document.querySelector('#el_muzw8goe_t4c0') || section?.querySelector('a, button');
    const bgImg = section?.querySelector('img.bg-image-responsive') || section?.querySelector('img');

    const hRect = header ? header.getBoundingClientRect() : null;
    const sRect = section ? section.getBoundingClientRect() : null;
    const cRect = container ? container.getBoundingClientRect() : null;
    const elRect = heading ? heading.getBoundingClientRect() : null;
    const bRect = button ? button.getBoundingClientRect() : null;
    const imgRect = bgImg ? bgImg.getBoundingClientRect() : null;

    const sStyle = section ? window.getComputedStyle(section) : null;
    const imgStyle = bgImg ? window.getComputedStyle(bgImg) : null;
    const elStyle = heading ? window.getComputedStyle(heading) : null;

    return {
      window: {
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        devicePixelRatio: window.devicePixelRatio,
      },
      header: hRect ? { y: hRect.y, height: hRect.height } : null,
      section: sRect ? {
        top: sRect.top,
        left: sRect.left,
        width: sRect.width,
        height: sRect.height,
        minHeightStyle: sStyle?.minHeight,
        paddingTop: sStyle?.paddingTop,
        paddingBottom: sStyle?.paddingBottom,
        className: section.className,
      } : null,
      container: cRect ? {
        top: cRect.top,
        left: cRect.left,
        width: cRect.width,
        height: cRect.height,
      } : null,
      heading: elRect ? {
        top: elRect.top,
        left: elRect.left,
        width: elRect.width,
        height: elRect.height,
        transform: elStyle?.transform,
        fontSize: elStyle?.fontSize,
      } : null,
      button: bRect ? {
        top: bRect.top,
        left: bRect.left,
        width: bRect.width,
        height: bRect.height,
      } : null,
      bgImage: imgRect ? {
        top: imgRect.top,
        left: imgRect.left,
        width: imgRect.width,
        height: imgRect.height,
        objectFit: imgStyle?.objectFit,
        objectPosition: imgStyle?.objectPosition,
      } : null,
    };
  });

  console.log('Medición Tienda Pública:', JSON.stringify(liveMeasurements, null, 2));

  // ================= 2. MEDICIÓN DEL EDITOR VISUAL =================
  console.log(`\n2. Midiendo Editor Visual en http://localhost:3000/es-ES/admin/homepage (${VIEWPORT_WIDTH}x${VIEWPORT_HEIGHT})...`);
  const editorContext = await browser.newContext({
    viewport: { width: VIEWPORT_WIDTH, height: VIEWPORT_HEIGHT },
  });
  const editorPage = await editorContext.newPage();
  await editorPage.addInitScript(() => {
    localStorage.setItem('admin_editor_experience_mode', 'pro');
  });
  await editorPage.goto('http://localhost:3000/es-ES/admin/homepage', { waitUntil: 'domcontentloaded' });
  await editorPage.waitForSelector('[data-simulator="true"]');
  await editorPage.waitForTimeout(3000);

  const editorMeasurements = await editorPage.evaluate(() => {
    // Simulator scale
    const scaleWrapper = document.querySelector('[data-canvas-scale]');
    const simulator = document.querySelector('[data-simulator="true"]');
    const zoomContainer = scaleWrapper ? scaleWrapper.closest('[style*="scale"]') : null;

    const editorHeaderNotice = document.querySelector('.bg-neutral-950\\/95'); // Notice bar inside EditorStaticHeader
    const topHandle = document.querySelector('[title*="margen superior"]')?.closest('.relative');

    const header = simulator ? simulator.querySelector('header') : document.querySelector('header');
    const section = simulator ? (simulator.querySelector('section#sec_muzw8god_fmtl') || simulator.querySelector('section')) : null;
    const heading = simulator ? (simulator.querySelector('#el_mvgoxjr6_go9x') || section?.querySelector('h2')) : null;
    const container = heading?.closest('.mx-auto') || section?.querySelector('.mx-auto') || section?.querySelector('[class*="max-w-"]');
    const button = simulator ? (simulator.querySelector('#el_muzw8goe_t4c0') || section?.querySelector('a, button')) : null;
    const bgImg = section?.querySelector('img.bg-image-responsive') || section?.querySelector('img');

    // Scale calculations
    const scaleAttr = scaleWrapper ? parseFloat(scaleWrapper.getAttribute('data-canvas-scale')) : 1;
    const scaleStyle = scaleWrapper?.style?.zoom ? parseFloat(scaleWrapper.style.zoom) : (scaleWrapper?.style?.transform || '1');
    const zoomStyle = zoomContainer?.style?.transform || 'none';

    // Rects in physical screen coordinates
    const sRect = section ? section.getBoundingClientRect() : null;
    const cRect = container ? container.getBoundingClientRect() : null;
    const elRect = heading ? heading.getBoundingClientRect() : null;
    const bRect = button ? button.getBoundingClientRect() : null;
    const simRect = simulator ? simulator.getBoundingClientRect() : null;
    const hNoticeRect = editorHeaderNotice ? editorHeaderNotice.getBoundingClientRect() : null;
    const topHandleRect = topHandle ? topHandle.getBoundingClientRect() : null;

    const sStyle = section ? window.getComputedStyle(section) : null;
    const imgStyle = bgImg ? window.getComputedStyle(bgImg) : null;
    const elStyle = heading ? window.getComputedStyle(heading) : null;

    // OffsetWidth/Height (unscaled canvas coordinates)
    const unscaledSection = section ? {
      width: section.offsetWidth,
      height: section.offsetHeight,
      offsetTop: section.offsetTop,
      paddingTop: sStyle?.paddingTop,
      paddingBottom: sStyle?.paddingBottom,
      minHeight: sStyle?.minHeight,
    } : null;

    const unscaledContainer = container ? {
      width: container.offsetWidth,
      height: container.offsetHeight,
      offsetTop: container.offsetTop,
    } : null;

    const unscaledHeading = heading ? {
      width: heading.offsetWidth,
      height: heading.offsetHeight,
      offsetTop: heading.offsetTop,
      transform: elStyle?.transform,
      fontSize: elStyle?.fontSize,
    } : null;

    return {
      scaling: {
        scaleAttr,
        scaleStyle,
        zoomStyle,
        simulatorRect: simRect ? { width: simRect.width, height: simRect.height } : null,
        canvasElementWidth: scaleWrapper?.style?.width,
      },
      editorInjectedBlocks: {
        headerNotice: hNoticeRect ? { height: hNoticeRect.height, inFlow: window.getComputedStyle(editorHeaderNotice).position } : null,
        topDividerHandle: topHandleRect ? { height: topHandleRect.height, inFlow: window.getComputedStyle(topHandle).position } : null,
      },
      unscaledDOM: {
        section: unscaledSection,
        container: unscaledContainer,
        heading: unscaledHeading,
      },
      physicalRects: {
        section: sRect ? { top: sRect.top, left: sRect.left, width: sRect.width, height: sRect.height } : null,
        container: cRect ? { top: cRect.top, left: cRect.left, width: cRect.width, height: cRect.height } : null,
        heading: elRect ? { top: elRect.top, left: elRect.left, width: elRect.width, height: elRect.height } : null,
        button: bRect ? { top: bRect.top, left: bRect.left, width: bRect.width, height: bRect.height } : null,
      },
      styles: {
        sectionMinHeight: sStyle?.minHeight,
        sectionPaddingTop: sStyle?.paddingTop,
        sectionPaddingBottom: sStyle?.paddingBottom,
        imgObjectFit: imgStyle?.objectFit,
        imgObjectPosition: imgStyle?.objectPosition,
      }
    };
  });

  console.log('Medición Editor Visual:', JSON.stringify(editorMeasurements, null, 2));

  // ================= 3. ANÁLISIS COMPARATIVO PRECISO =================
  console.log('\n--- COMPARATIVA EXACTA Y DESGLOSE EN PÍXELES ---');

  if (liveMeasurements.section && editorMeasurements.unscaledDOM.section) {
    const liveSecW = liveMeasurements.section.width;
    const liveSecH = liveMeasurements.section.height;
    const edSecW = editorMeasurements.unscaledDOM.section.width;
    const edSecH = editorMeasurements.unscaledDOM.section.height;

    console.log(`\n1. SECCIÓN (HERO):`);
    console.log(`- Web Pública: ${liveSecW}px x ${liveSecH}px (minHeight: ${liveMeasurements.section.minHeightStyle}, pt: ${liveMeasurements.section.paddingTop}, pb: ${liveMeasurements.section.paddingBottom})`);
    console.log(`- Editor Canvas: ${edSecW}px x ${edSecH}px (minHeight: ${editorMeasurements.styles.sectionMinHeight}, pt: ${editorMeasurements.styles.sectionPaddingTop}, pb: ${editorMeasurements.styles.sectionPaddingBottom})`);
    console.log(`- Diferencia de ancho: ${edSecW - liveSecW} px`);
    console.log(`- Diferencia de alto: ${edSecH - liveSecH} px`);

    const liveContW = liveMeasurements.container.width;
    const liveContH = liveMeasurements.container.height;
    const edContW = editorMeasurements.unscaledDOM.container.width;
    const edContH = editorMeasurements.unscaledDOM.container.height;

    console.log(`\n2. CONTENEDOR INTERNO:`);
    console.log(`- Web Pública: ${liveContW}px x ${liveContH}px (top relativo a sección: ${liveMeasurements.container.top - liveMeasurements.section.top}px)`);
    console.log(`- Editor Canvas: ${edContW}px x ${edContH}px (top relativo a sección: ${editorMeasurements.unscaledDOM.container.offsetTop}px)`);
    console.log(`- Diferencia de ancho: ${edContW - liveContW} px`);
    console.log(`- Diferencia de alto: ${edContH - liveContH} px`);
    console.log(`- Diferencia de posición Y contenedor dentro de sección: ${editorMeasurements.unscaledDOM.container.offsetTop - (liveMeasurements.container.top - liveMeasurements.section.top)} px`);

    const liveHeadRelX = liveMeasurements.heading.left - liveMeasurements.section.left;
    const liveHeadRelY = liveMeasurements.heading.top - liveMeasurements.section.top;
    const liveHeadRelContY = liveMeasurements.heading.top - liveMeasurements.container.top;

    // In editor, calculate relative position in unscaled canvas
    // offsetTop of heading relative to container, or relative to section
    const edHeadRelSecY = editorMeasurements.unscaledDOM.container.offsetTop + editorMeasurements.unscaledDOM.heading.offsetTop;
    
    console.log(`\n3. TEXTO HERO ("VISTE A TU PANTERA INTERIOR"):`);
    console.log(`- Web Pública: Y relativo a la sección = ${liveHeadRelY.toFixed(1)} px (${((liveHeadRelY / liveSecH) * 100).toFixed(2)}% de la sección)`);
    console.log(`- Web Pública: Y relativo al contenedor = ${liveHeadRelContY.toFixed(1)} px`);
    console.log(`- Web Pública transform: ${liveMeasurements.heading.transform}`);
    console.log(`- Editor Canvas: Y relativo a la sección = ${edHeadRelSecY.toFixed(1)} px (${((edHeadRelSecY / edSecH) * 100).toFixed(2)}% de la sección)`);
    console.log(`- Editor Canvas transform: ${editorMeasurements.unscaledDOM.heading.transform}`);

    const diffY = edHeadRelSecY - liveHeadRelY;
    console.log(`\n>>> DESVIACIÓN TOTAL EN Y DEL TEXTO: ${diffY.toFixed(1)} px`);
    console.log(`>>> DESGLOSE DE CAUSAS MEDIDAS:`);
    console.log(`- Inyección Header Notice ("Cabecera • Ineditable"): ${editorMeasurements.editorInjectedBlocks.headerNotice?.height || 0} px`);
    console.log(`- Inyección SectionDividerHandle superior: ${editorMeasurements.editorInjectedBlocks.topDividerHandle?.height || 0} px`);
    console.log(`- Diferencia en padding-top de la sección: ${parseFloat(editorMeasurements.styles.sectionPaddingTop) - parseFloat(liveMeasurements.section.paddingTop)} px`);
    console.log(`- Diferencia en altura total de la sección: ${edSecH - liveSecH} px`);
    console.log(`- Altura simulator RealisticLaptop: ${editorMeasurements.scaling.simulatorRect?.height} px (vs viewport navegador ${VIEWPORT_HEIGHT} px)`);
    console.log(`- Factor de escala interno canvas: ${editorMeasurements.scaling.scaleAttr} (zoom: ${editorMeasurements.scaling.scaleStyle})`);
  }

  await browser.close();
  console.log('\n--- MEDICIÓN DIAGNÓSTICA FINALIZADA ---');
}

runDiagnosis().catch(err => {
  console.error('Error en diagnóstico:', err);
  process.exit(1);
});
