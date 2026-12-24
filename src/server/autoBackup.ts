import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { exportEcosystemSnapshotData, restoreEcosystemSnapshotData, type EcosystemStoreSnapshot } from './store.ts';
import { exportBrainItemsAndTasksSnapshot, restoreBrainItemsAndTasksSnapshot } from './brainStore.ts';
import type { BrainItem, BrainTask } from '../shared/brainTypes.ts';
import { logger } from './logger.ts';
import { writeJsonAtomicSync } from './atomicJson.ts';

export interface AutoBackupSummary {
  id: string;
  createdAt: string;
  reason: 'scheduled' | 'manual';
  sizeBytes: number;
  stats: {
    companies: number;
    brands: number;
    products: number;
    funnels: number;
    brainItems: number;
    brainTasks: number;
  };
}

interface StoredAutoBackup {
  id: string;
  createdAt: string;
  reason: 'scheduled' | 'manual';
  store: EcosystemStoreSnapshot;
  brain: { items: BrainItem[]; tasks: BrainTask[] };
}

const BACKUP_DIR = path.resolve(process.cwd(), 'data', 'auto-backups');
const MAX_BACKUPS = 14;

let timer: NodeJS.Timeout | null = null;
let lastBackupAt: string | undefined;

function ensureDir(): void {
  if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

export function getBackupIntervalMinutes(): number {
  const raw = Number(process.env.BACKUP_INTERVAL_MINUTES || 360);
  return Number.isFinite(raw) && raw >= 5 ? Math.floor(raw) : 360;
}

export async function createAutoBackup(reason: 'scheduled' | 'manual' = 'manual'): Promise<AutoBackupSummary> {
  ensureDir();
  const [store, brain] = await Promise.all([
    exportEcosystemSnapshotData(),
    Promise.resolve(exportBrainItemsAndTasksSnapshot()),
  ]);
  const id = `bkp-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const createdAt = new Date().toISOString();
  const payload: StoredAutoBackup = { id, createdAt, reason, store, brain };
  const filePath = path.join(BACKUP_DIR, `${id}.json`);
  writeJsonAtomicSync(filePath, payload, false);
  const sizeBytes = fs.statSync(filePath).size;
  lastBackupAt = createdAt;

  // Prune old backups
  const files = fs
    .readdirSync(BACKUP_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .reverse();
  for (const old of files.slice(MAX_BACKUPS)) {
    fs.rmSync(path.join(BACKUP_DIR, old), { force: true });
  }

  return {
    id,
    createdAt,
    reason,
    sizeBytes,
    stats: {
      companies: store.companies.length,
      brands: store.brands.length,
      products: store.products.length,
      funnels: store.funnels.length,
      brainItems: brain.items.length,
      brainTasks: brain.tasks.length,
    },
  };
}

export function listAutoBackups(): {
  intervalMinutes: number;
  lastBackupAt?: string;
  backups: AutoBackupSummary[];
} {
  ensureDir();
  const files = fs
    .readdirSync(BACKUP_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .reverse();
  const backups: AutoBackupSummary[] = [];
  for (const f of files) {
    try {
      const fp = path.join(BACKUP_DIR, f);
      const stat = fs.statSync(fp);
      const parsed = JSON.parse(fs.readFileSync(fp, 'utf8')) as StoredAutoBackup;
      backups.push({
        id: parsed.id,
        createdAt: parsed.createdAt,
        reason: parsed.reason,
        sizeBytes: stat.size,
        stats: {
          companies: parsed.store.companies.length,
          brands: parsed.store.brands.length,
          products: parsed.store.products.length,
          funnels: parsed.store.funnels.length,
          brainItems: parsed.brain.items.length,
          brainTasks: parsed.brain.tasks.length,
        },
      });
    } catch {
      // skip corrupt backup
    }
  }
  return {
    intervalMinutes: getBackupIntervalMinutes(),
    lastBackupAt: lastBackupAt ?? backups[0]?.createdAt,
    backups,
  };
}

export async function restoreAutoBackup(backupId: string): Promise<boolean> {
  const safeId = path.basename(backupId).replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) return false;
  const fp = path.join(BACKUP_DIR, `${safeId}.json`);
  if (!fs.existsSync(fp)) return false;
  const parsed = JSON.parse(fs.readFileSync(fp, 'utf8')) as StoredAutoBackup;
  await restoreEcosystemSnapshotData(parsed.store);
  restoreBrainItemsAndTasksSnapshot(parsed.brain);
  return true;
}

export function startScheduledAutoBackup(): void {
  if (timer || process.env.NODE_ENV === 'test') return;
  const intervalMs = getBackupIntervalMinutes() * 60 * 1000;
  timer = setInterval(() => {
    void createAutoBackup('scheduled').catch((err) => {
      logger.error('backup', 'Falha ao gerar backup automático', {
        error: err instanceof Error ? err.message : String(err),
      });
    });
  }, intervalMs);
  timer.unref();
}
