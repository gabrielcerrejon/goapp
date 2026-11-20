import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  applyDeltaToCachedMap,
  decideCacheSyncStrategy,
  resolveCachedSyncTokenUid,
  invalidateCachedSyncToken,
  recordUserDomainMutation,
  getUserCacheManifest,
  invalidateUserDeltaCache,
} from '../../lib/cache/userDeltaCache';

const ROOT = path.resolve(__dirname, '..', '..');

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Firestore Incremental Delta Cache & Read-Reduction Architecture', () => {
  beforeEach(() => {
    invalidateUserDeltaCache();
  });

  describe('decideCacheSyncStrategy (0-read vs delta-only decision)', () => {
    it('returns initial_load when domain cache is not yet initialized', () => {
      expect(
        decideCacheSyncStrategy({
          initialized: false,
          cachedVersion: -1,
          remoteVersion: 3,
          watermarkMs: 0,
        })
      ).toBe('initial_load');
    });

    it('returns cache_hit (0 Firestore reads) when cached version matches remote version', () => {
      expect(
        decideCacheSyncStrategy({
          initialized: true,
          cachedVersion: 5,
          remoteVersion: 5,
          watermarkMs: 1700000000000,
        })
      ).toBe('cache_hit');
    });

    it('returns delta_query when remote version advanced and watermark exists', () => {
      expect(
        decideCacheSyncStrategy({
          initialized: true,
          cachedVersion: 5,
          remoteVersion: 6,
          watermarkMs: 1700000000000,
          supportsDeltaQuery: true,
        })
      ).toBe('delta_query');
    });

    it('returns delta_query for periodic client-writable probe without full collection reload', () => {
      expect(
        decideCacheSyncStrategy({
          initialized: true,
          cachedVersion: 5,
          remoteVersion: 5,
          watermarkMs: 1700000000000,
          supportsDeltaQuery: true,
          needsClientDeltaProbe: true,
        })
      ).toBe('delta_query');
    });

    it('returns initial_load only when full reconcile is explicitly required', () => {
      expect(
        decideCacheSyncStrategy({
          initialized: true,
          cachedVersion: 5,
          remoteVersion: 5,
          watermarkMs: 1700000000000,
          needsFullReconcile: true,
        })
      ).toBe('initial_load');
    });
  });

  describe('applyDeltaToCachedMap (incremental merge & delete tombstones)', () => {
    it('merges added/edited docs and removes tombstoned docs while preserving untouched entries', () => {
      const initial = new Map<string, any>([
        ['t1', { id: 't1', title: 'Untouched', updatedAtMs: 1000 }],
        ['t2', { id: 't2', title: 'Old Title', updatedAtMs: 1100 }],
        ['t3', { id: 't3', title: 'To Be Deleted', updatedAtMs: 1200 }],
      ]);

      const result = applyDeltaToCachedMap(initial, {
        upsertedDocs: [
          { id: 't2', title: 'Updated Title', updatedAtMs: 2000 },
          { id: 't4', title: 'Brand New Task', updatedAtMs: 2500 },
        ],
        deletedTombstones: [
          { id: 't3', atMs: 2600 },
          { id: 't1', atMs: 500 }, // stale tombstone older than watermark -> ignored
        ],
        watermarkMs: 1500,
        idKey: 'id',
      });

      expect(result.appliedUpserts).toBe(2);
      expect(result.appliedDeletes).toBe(1);
      expect(result.watermarkMs).toBe(2600);
      expect(result.map.get('t1')?.title).toBe('Untouched');
      expect(result.map.get('t2')?.title).toBe('Updated Title');
      expect(result.map.has('t3')).toBe(false);
      expect(result.map.get('t4')?.title).toBe('Brand New Task');
    });
  });

  describe('resolveCachedSyncTokenUid (O(1) token resolution cache)', () => {
    it('caches token->uid lookups and re-fetches only after invalidation', async () => {
      const hash = 'token_hash_test_001';
      invalidateCachedSyncToken(hash);
      const loader = vi.fn().mockResolvedValue('uid_student_1');

      const first = await resolveCachedSyncTokenUid(hash, loader);
      const second = await resolveCachedSyncTokenUid(hash, loader);
      expect(first).toBe('uid_student_1');
      expect(second).toBe('uid_student_1');
      expect(loader).toHaveBeenCalledTimes(1);

      invalidateCachedSyncToken(hash);
      const third = await resolveCachedSyncTokenUid(hash, loader);
      expect(third).toBe('uid_student_1');
      expect(loader).toHaveBeenCalledTimes(2);
    });
  });

  describe('Per-UID cache isolation (Zero-Trust)', () => {
    it('isolates version increments and tombstones strictly by authenticated UID', async () => {
      await recordUserDomainMutation('uid_alpha', 'tasks', {
        upsertedDocs: [{ id: 'task_a', title: 'Alpha Private' }],
        deletedIds: ['task_old_a'],
        persistManifest: false,
      });

      const manifestA = await getUserCacheManifest('uid_alpha');
      const manifestB = await getUserCacheManifest('uid_beta');

      expect(manifestA.tasksVer).toBe(1);
      expect(manifestA.deleted.tasks.map((d: any) => d.id)).toContain('task_old_a');
      expect(manifestB.tasksVer).toBe(0);
      expect(manifestB.deleted.tasks).toHaveLength(0);
    });
  });

  describe('Codebase Read-Reduction Guards', () => {
    it('routes AI Assistant Firestore reads through userDeltaCache instead of raw full-collection scans', () => {
      const code = readRepoFile('lib/groq/dashboardAssistant.js');
      expect(code).toContain('getUserCacheManifest');
      expect(code).toContain('syncUserCollectionDelta');
      expect(code).toContain('syncUserSingleDocCached');
      expect(code).not.toContain("userRef.collection('facetas').limit");
      expect(code).not.toContain("userRef.collection('tasks').limit");
      expect(code).not.toContain("userRef.collection('campusEvaluatedTasks').limit");
    });

    it('prevents /api/campus/sync deltaHeartbeat from scanning campusEvaluatedTasks', () => {
      const code = readRepoFile('app/api/campus/sync/route.js');
      const start = code.indexOf('if (body?.deltaHeartbeat === true)');
      const end = code.indexOf('// 1. Normalize extension payload');
      expect(start).toBeGreaterThan(-1);
      expect(end).toBeGreaterThan(start);
      const heartbeatSection = code.slice(start, end);
      expect(heartbeatSection).not.toContain('getEvaluatedTasksMap');
      expect(heartbeatSection).toContain('cachedSummary');
    });

    it('supports version-gated 0-read notModified responses on /api/campus/sync-status', () => {
      const code = readRepoFile('app/api/campus/sync-status/route.js');
      expect(code).toContain('knownVersion');
      expect(code).toContain('notModified');
      expect(code).toContain('cacheVersion');
    });

    it('throttles CampusSyncPanel and lazy-loads confidential tasks only when toggled open', () => {
      const code = readRepoFile('components/account/CampusSyncPanel.jsx');
      expect(code).toContain('AUTO_REFRESH_INTERVAL_MS = 15 * 60 * 1000');
      expect(code).toContain('AUTO_EXTENSION_SYNC_COOLDOWN_MS = 10 * 60 * 1000');
      expect(code).toContain('if (!uid || !confidentialOpen || confidentialUnlocked) return undefined;');
    });

    it('throttles extension background sync and skips remote heartbeat / tab broadcast on zero delta', () => {
      const code = readRepoFile('campus-sync-extension/background/service-worker.js');
      expect(code).toContain('HEARTBEAT_MIN_INTERVAL_MS = 25 * 60 * 1000');
      expect(code).toContain('MOODLE_SESSION_COOLDOWN_MS = 10 * 60 * 1000');
      expect(code).toContain('skippedRemoteDueToZeroDelta');
    });

    it('short-circuits /api/calendar/events when no calendar source is connected and throttles CalendarWorkspace', () => {
      const routeCode = readRepoFile('app/api/calendar/events/route.js');
      expect(routeCode).toContain("if (source === 'none')");
      expect(routeCode).toContain('recordUserDomainMutation');

      const uiCode = readRepoFile('components/account/CalendarWorkspace.jsx');
      expect(uiCode).toContain('facetsRef');
      expect(uiCode).toContain('10 * 60 * 1000');
    });

    it('enables IndexedDB persistentLocalCache on Firebase Client SDK and deduplicates realtime listeners', () => {
      const clientCode = readRepoFile('lib/firebase/client.js');
      expect(clientCode).toContain('persistentLocalCache');
      expect(clientCode).toContain('persistentMultipleTabManager');

      const facetsCode = readRepoFile('services/facets.js');
      const tasksCode = readRepoFile('services/tasks.js');
      const momentsCode = readRepoFile('services/moments.js');

      expect(facetsCode).toContain('facetsListenerPool');
      expect(tasksCode).toContain('tasksListenerPool');
      expect(momentsCode).toContain('momentsListenerPool');
      // Critical firestore.rules invariant: isValidMomentDoc uses hasOnly without updatedAtMs
      expect(momentsCode).not.toContain('updatedAtMs');
    });

    it('exposes public/downloads/campus-sync-extension.zip without 404 from gitignore or next-intl middleware', () => {
      const gitignore = readRepoFile('.gitignore');
      expect(gitignore).toContain('!public/downloads/campus-sync-extension.zip');

      const middleware = readRepoFile('middleware.js');
      expect(middleware).toContain("pathname.startsWith('/downloads')");
      expect(middleware).toContain('|zip)');

      const pkg = readRepoFile('package.json');
      expect(pkg).toContain('build-campus-extension.mjs');

      expect(fs.existsSync(path.join(ROOT, 'public/downloads/campus-sync-extension.zip'))).toBe(true);
    });
  });
});
