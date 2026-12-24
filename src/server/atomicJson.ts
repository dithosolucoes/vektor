import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const activeLocks = new Map<string, Promise<void>>();

/**
 * Ensures the parent directory exists before reading/writing a JSON file.
 */
export function ensureParentDir(filePath: string): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

/**
 * Writes JSON atomically via a unique temp file + fsync + rename so
 * concurrent saves or sudden crashes can never truncate the target file.
 */
export function writeJsonAtomicSync(filePath: string, data: unknown, pretty = true): void {
  ensureParentDir(filePath);
  const nonce = `${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}`;
  const tmpFile = `${filePath}.${nonce}.tmp`;
  const payload = pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data);
  let fd: number | null = null;
  try {
    fd = fs.openSync(tmpFile, 'w');
    fs.writeFileSync(fd, payload, 'utf8');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    fs.renameSync(tmpFile, filePath);
  } catch (err) {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore close error during cleanup
      }
    }
    try {
      if (fs.existsSync(tmpFile)) {
        fs.unlinkSync(tmpFile);
      }
    } catch {
      // ignore unlink error during cleanup
    }
    throw err;
  }
}

/**
 * Safely reads and parses a JSON file, returning the fallback if missing or corrupt.
 */
export function readJsonSafeSync<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/**
 * Serializes async operations targeting the same logical key (typically a file path)
 * to eliminate overlapping read-modify-write races inside the Node process.
 */
export async function withFileLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = activeLocks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => gate);
  activeLocks.set(key, chained);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (activeLocks.get(key) === chained) {
      activeLocks.delete(key);
    }
  }
}
