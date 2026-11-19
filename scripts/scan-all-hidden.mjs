import fs from 'fs';
import path from 'path';

async function scanEverything() {
  console.log('=== ESCANEO EXHAUSTIVO DE ELEMENTOS OCULTOS (hideOnMobile & hideOnDesktop) ===\n');

  const findings = [];

  function checkElement(el, location) {
    if (!el || typeof el !== 'object') return;
    const hideDesk = el.responsive?.hideOnDesktop || el.style?.hideOnDesktop || el.viewports?.desktop?.hidden;
    const hideMob = el.responsive?.hideOnMobile || el.style?.hideOnMobile || el.viewports?.mobile?.hidden;

    if (hideDesk || hideMob) {
      findings.push({
        location,
        elementId: el.id,
        type: el.type,
        text: (el.content?.text || el.content?.title || '(sin texto)').slice(0, 40),
        hideOnDesktop: Boolean(hideDesk),
        hideOnMobile: Boolean(hideMob),
      });
    }
  }

  function traverse(obj, location = '') {
    if (!obj || typeof obj !== 'object') return;

    if (Array.isArray(obj)) {
      obj.forEach((item, idx) => traverse(item, `${location}[${idx}]`));
      return;
    }

    if (obj.containers && Array.isArray(obj.containers)) {
      obj.containers.forEach((c, cIdx) => {
        if (c.elements && Array.isArray(c.elements)) {
          c.elements.forEach(el => checkElement(el, `${location}.containers[${cIdx}].elements`));
        }
      });
    }

    if (obj.elements && Array.isArray(obj.elements)) {
      obj.elements.forEach(el => checkElement(el, `${location}.elements`));
    }

    for (const key of Object.keys(obj)) {
      if (key !== 'containers' && key !== 'elements' && typeof obj[key] === 'object') {
        traverse(obj[key], `${location}.${key}`);
      }
    }
  }

  // 1. Scan API published homepage
  try {
    const resPub = await fetch('http://localhost:3000/api/homepage?mode=published');
    if (resPub.ok) {
      const dataPub = await resPub.json();
      traverse(dataPub, 'API(homepage?mode=published)');
    }
  } catch (e) {
    console.error('Error fetching published homepage:', e.message);
  }

  // 2. Scan API draft homepage
  try {
    const resDraft = await fetch('http://localhost:3000/api/homepage?mode=draft');
    if (resDraft.ok) {
      const dataDraft = await resDraft.json();
      traverse(dataDraft, 'API(homepage?mode=draft)');
    }
  } catch (e) {
    console.error('Error fetching draft homepage:', e.message);
  }

  // 3. Scan backups
  if (fs.existsSync('backups')) {
    fs.readdirSync('backups').forEach(f => {
      if (f.endsWith('.json')) {
        try {
          const content = JSON.parse(fs.readFileSync(path.join('backups', f), 'utf8'));
          traverse(content, `backup(${f})`);
        } catch (e) {}
      }
    });
  }

  // 4. Scan schema defaults
  try {
    const schemaFile = fs.readFileSync('lib/builder/schema.js', 'utf8');
    // search for hideOnMobile or hideOnDesktop in schema
    const hasSchemaDesk = schemaFile.includes('hideOnDesktop: true');
    const hasSchemaMob = schemaFile.includes('hideOnMobile: true');
    console.log('Schema defaults: hideOnDesktop:', hasSchemaDesk, '| hideOnMobile:', hasSchemaMob);
  } catch (e) {}

  console.log(`\n======================================================`);
  console.log(`TOTAL COINCIDENCIAS ENCONTRADAS: ${findings.length}`);
  console.log(`======================================================`);
  console.log(JSON.stringify(findings, null, 2));
}

scanEverything();
