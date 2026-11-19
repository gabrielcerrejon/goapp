/**
 * Standalone CLI helper to push evaluated Campus Sync tasks to Google Calendar in red (colorId: "11").
 * Usage:
 *   node scripts/sync-campus-to-calendar.mjs --uid <FIREBASE_UID> --google-token <OAUTH_ACCESS_TOKEN>
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

function loadEnvLocal() {
  const envPath = path.join(ROOT_DIR, '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const eqIdx = trimmed.indexOf('=');
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function getArg(flag) {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 && idx + 1 < process.argv.length ? process.argv[idx + 1] : '';
}

async function main() {
  loadEnvLocal();
  const uid = getArg('--uid') || process.env.CAMPUS_SYNC_UID || '';
  const googleToken = getArg('--google-token') || process.env.GOOGLE_CALENDAR_ACCESS_TOKEN || '';

  if (!uid || !googleToken) {
    console.error(
      'Uso: node scripts/sync-campus-to-calendar.mjs --uid <UID> --google-token <OAUTH_ACCESS_TOKEN>'
    );
    process.exit(1);
  }

  const { getEvaluatedTasksMap, markEvaluatedTaskCalendarSynced } = await import(
    '../lib/campus/storage.js'
  );
  const { pushEvaluatedTasksToGoogleCalendar } = await import(
    '../lib/campus/googleCalendarPush.js'
  );

  const map = await getEvaluatedTasksMap(uid);
  const tasks = Object.values(map);
  console.log(`Encontradas ${tasks.length} tareas evaluadas para uid=${uid}.`);

  const result = await pushEvaluatedTasksToGoogleCalendar({
    accessToken: googleToken,
    evaluatedTasks: tasks,
    markSyncedFn: (taskKey, calInfo) => markEvaluatedTaskCalendarSynced(uid, taskKey, calInfo),
  });

  console.log('Resultado Google Calendar (color rojo #11):', JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error('Error:', err?.message || err);
  process.exit(1);
});
