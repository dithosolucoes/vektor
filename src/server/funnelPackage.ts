import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { getFunnel, importFunnelFromJson, saveFunnel } from './store.ts';
import { createBrainItem, createBrainTask, getBrainState } from './brainStore.ts';
import type { Funnel, FunnelAssetKind, FunnelAssetRecord } from '../shared/types.ts';
import type { BrainItemKind, BrainItemStatus, BrainTaskPriority, BrainTaskStatus } from '../shared/brainTypes.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const ASSETS_ROOT = path.resolve(DATA_DIR, 'funnel-assets');
const INDEX_FILE = path.resolve(DATA_DIR, 'funnel-assets-index.json');

export const MAX_PACKAGE_FILES = 5000;
export const MAX_SINGLE_ASSET_BYTES = 250 * 1024 * 1024; // 250 MB per file (videos, PSDs, PDFs, etc.)
export const MAX_PACKAGE_TOTAL_BYTES = 1024 * 1024 * 1024; // 1 GB uncompressed per .ZIP package
export const MAX_ZIP_UPLOAD_BYTES = 1024 * 1024 * 1024; // 1 GB compressed .ZIP request body

const MAX_SINGLE_ASSET_MB = Math.round(MAX_SINGLE_ASSET_BYTES / (1024 * 1024));
const MAX_PACKAGE_TOTAL_MB = Math.round(MAX_PACKAGE_TOTAL_BYTES / (1024 * 1024));

interface StoredAssetEntry extends FunnelAssetRecord {
  storageKey: string;
}

interface AssetsIndexFile {
  version: 1;
  items: StoredAssetEntry[];
}

function ensureDirs(): void {
  fs.mkdirSync(ASSETS_ROOT, { recursive: true });
}

function readIndex(): AssetsIndexFile {
  ensureDirs();
  try {
    if (!fs.existsSync(INDEX_FILE)) return { version: 1, items: [] };
    const raw = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8')) as AssetsIndexFile;
    if (!raw || !Array.isArray(raw.items)) return { version: 1, items: [] };
    return raw;
  } catch {
    return { version: 1, items: [] };
  }
}

function writeIndex(index: AssetsIndexFile): void {
  ensureDirs();
  const tmp = `${INDEX_FILE}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(tmp, JSON.stringify(index, null, 2), 'utf8');
    fs.renameSync(tmp, INDEX_FILE);
  } catch (err) {
    try {
      if (fs.existsSync(tmp)) fs.rmSync(tmp, { force: true });
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

function stripStorageKey(entry: StoredAssetEntry): FunnelAssetRecord {
  const { storageKey: _ignored, ...pub } = entry;
  return pub;
}

function sanitizeIdSegment(id: string): string {
  const clean = id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  return clean || 'default';
}

function resolveSafeFunnelDir(funnelId: string): string {
  const safeId = sanitizeIdSegment(funnelId);
  const dir = path.resolve(ASSETS_ROOT, safeId);
  if (!dir.startsWith(ASSETS_ROOT + path.sep)) {
    throw new Error('Identificador de funil inválido.');
  }
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * Normalizes a relative path inside a ZIP or uploaded folder and strictly blocks
 * Zip-Slip, path traversal (`..`), absolute paths, drive letters, and null bytes.
 */
export function sanitizeRelativePackagePath(rawPath: string): string | null {
  if (!rawPath || typeof rawPath !== 'string') return null;
  if (rawPath.includes('\0')) return null;
  let norm = rawPath.replace(/\\/g, '/').trim();
  if (!norm) return null;
  // Block Windows drive letters like C:/
  if (/^[a-zA-Z]:/.test(norm)) return null;
  norm = norm.replace(/^\/+/, '').replace(/^\.\//, '');
  if (!norm || norm.endsWith('/')) return null;

  const segments = norm.split('/').filter((s) => s.length > 0 && s !== '.');
  if (segments.length === 0) return null;
  if (segments.some((s) => s === '..')) return null;

  // Ignore macOS / Windows junk metadata files
  const last = segments[segments.length - 1];
  if (segments[0] === '__MACOSX' || last === '.DS_Store' || last === 'Thumbs.db') {
    return null;
  }

  return segments.join('/');
}

const MIME_BY_EXT: Record<string, string> = {
  // Images
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  // Video
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/mp4',
  '.ogv': 'video/ogg',
  // Audio
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  // Docs & Web
  '.pdf': 'application/pdf',
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.ts': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.zip': 'application/zip',
  '.rar': 'application/vnd.rar',
  '.7z': 'application/x-7z-compressed',
};

const INLINE_SAFE_EXTS = new Set<string>([
  '.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.avif',
  '.mp4', '.webm', '.mov', '.m4v', '.ogv',
  '.mp3', '.wav', '.m4a', '.ogg', '.oga', '.aac', '.flac',
  '.pdf',
]);

const TEXT_PREVIEW_EXTS = new Set<string>([
  '.html', '.htm', '.txt', '.md', '.json', '.csv', '.css', '.js', '.mjs', '.ts', '.tsx', '.jsx', '.xml', '.yml', '.yaml', '.sql', '.svg',
]);

export function classifyAssetKind(filename: string, mimeType?: string): FunnelAssetKind {
  const ext = path.extname(filename).toLowerCase();
  const mime = (mimeType || '').toLowerCase();
  if (['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.avif', '.svg', '.ico', '.psd', '.ai', '.fig', '.sketch'].includes(ext) || mime.startsWith('image/')) {
    return 'image';
  }
  if (['.mp4', '.webm', '.mov', '.m4v', '.ogv', '.avi', '.mkv', '.wmv'].includes(ext) || mime.startsWith('video/')) {
    return 'video';
  }
  if (['.mp3', '.wav', '.m4a', '.ogg', '.oga', '.aac', '.flac', '.opus', '.wma'].includes(ext) || mime.startsWith('audio/')) {
    return 'audio';
  }
  if (ext === '.pdf' || mime === 'application/pdf') return 'pdf';
  if (ext === '.html' || ext === '.htm' || mime === 'text/html') return 'html';
  if (['.txt', '.md', '.json', '.csv', '.css', '.js', '.mjs', '.ts', '.tsx', '.jsx', '.xml', '.yml', '.yaml', '.sql', '.rtf'].includes(ext) || mime.startsWith('text/')) {
    return 'text';
  }
  if (['.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.odt', '.ods', '.odp', '.pages', '.numbers', '.key'].includes(ext)) {
    return 'document';
  }
  if (['.zip', '.rar', '.7z', '.tar', '.gz'].includes(ext)) return 'archive';
  return 'other';
}

export function isInlineSafeExtension(ext: string): boolean {
  return INLINE_SAFE_EXTS.has(ext.toLowerCase());
}

export function resolveMimeType(filename: string, providedMime?: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (MIME_BY_EXT[ext]) return MIME_BY_EXT[ext];
  if (providedMime && providedMime !== 'application/octet-stream' && /^[a-z0-9.+-]+\/[a-z0-9.+-]+/i.test(providedMime)) {
    return providedMime;
  }
  return 'application/octet-stream';
}

export function sanitizeDownloadFilename(name: string): string {
  const base = path.basename(name || 'arquivo').replace(/[\r\n"<>|:*?\\/]+/g, '_').trim();
  return base.slice(0, 140) || 'arquivo';
}

export function listFunnelAssets(funnelId: string, nodeId?: string): FunnelAssetRecord[] {
  const index = readIndex();
  return index.items
    .filter((item) => item.funnelId === funnelId && (!nodeId || item.nodeId === nodeId))
    .sort((a, b) => {
      if (Boolean(a.isCover) !== Boolean(b.isCover)) {
        return a.isCover ? -1 : 1;
      }
      return b.createdAt.localeCompare(a.createdAt);
    })
    .map(stripStorageKey);
}

export interface PreparedAssetTarget {
  safeOriginal: string;
  safeExt: string;
  storageKey: string;
  targetPath: string;
}

export function prepareFunnelAssetTarget(funnelId: string, originalName: string): PreparedAssetTarget {
  const safeOriginal = sanitizeDownloadFilename(originalName);
  const rawExt = path.extname(safeOriginal).toLowerCase();
  const safeExt = /^\.[a-z0-9]{1,12}$/.test(rawExt) ? rawExt : '';
  const storageKey = `${crypto.randomUUID()}${safeExt}`;
  const funnelDir = resolveSafeFunnelDir(funnelId);
  const targetPath = path.resolve(funnelDir, storageKey);
  if (!targetPath.startsWith(funnelDir + path.sep)) {
    throw new Error('Caminho de armazenamento inválido.');
  }
  return { safeOriginal, safeExt, storageKey, targetPath };
}

export function finalizeFunnelAssetFile(input: {
  funnelId: string;
  target: PreparedAssetTarget;
  sizeBytes: number;
  nodeId?: string;
  relativePath?: string;
  folder?: string;
  mimeType?: string;
  label?: string;
  notes?: string;
  setAsCover?: boolean;
}): FunnelAssetRecord {
  if (!input.sizeBytes || input.sizeBytes <= 0) {
    throw new Error('Arquivo vazio.');
  }
  if (input.sizeBytes > MAX_SINGLE_ASSET_BYTES) {
    throw new Error(`Arquivo excede o limite de ${MAX_SINGLE_ASSET_MB} MB.`);
  }

  const { safeOriginal, safeExt, storageKey } = input.target;
  const safeRel =
    sanitizeRelativePackagePath(input.relativePath || '') ||
    `${(input.folder || 'assets').replace(/[^a-zA-Z0-9_-]/g, '') || 'assets'}/${safeOriginal}`;
  const folder = input.folder
    ? input.folder.replace(/^\/+|\/+$/g, '')
    : path.posix.dirname(safeRel) === '.'
      ? 'assets'
      : path.posix.dirname(safeRel);
  const kind = classifyAssetKind(safeOriginal, input.mimeType);
  const mimeType = resolveMimeType(safeOriginal, input.mimeType);
  const inlineSafe = isInlineSafeExtension(safeExt);

  const entry: StoredAssetEntry = {
    id: `ast-${crypto.randomBytes(5).toString('hex')}`,
    funnelId: input.funnelId,
    nodeId: input.nodeId || undefined,
    label: (input.label || safeOriginal.replace(safeExt, '')).slice(0, 120) || safeOriginal,
    originalName: safeOriginal,
    relativePath: safeRel,
    folder,
    ext: safeExt,
    mimeType,
    kind,
    sizeBytes: input.sizeBytes,
    inlineSafe,
    isCover: Boolean(input.setAsCover && inlineSafe && (kind === 'image' || kind === 'video')),
    notes: input.notes,
    storageKey,
    createdAt: new Date().toISOString(),
  };

  const index = readIndex();
  if (entry.isCover && entry.nodeId) {
    for (const item of index.items) {
      if (item.funnelId === entry.funnelId && item.nodeId === entry.nodeId) {
        item.isCover = false;
      }
    }
  }
  index.items.push(entry);
  writeIndex(index);

  return stripStorageKey(entry);
}

export function saveFunnelAsset(input: {
  funnelId: string;
  nodeId?: string;
  relativePath?: string;
  folder?: string;
  originalName: string;
  mimeType?: string;
  buffer: Buffer;
  label?: string;
  notes?: string;
  setAsCover?: boolean;
}): FunnelAssetRecord {
  if (!input.buffer || input.buffer.length === 0) {
    throw new Error('Arquivo vazio.');
  }
  if (input.buffer.length > MAX_SINGLE_ASSET_BYTES) {
    throw new Error(`Arquivo excede o limite de ${MAX_SINGLE_ASSET_MB} MB.`);
  }

  const target = prepareFunnelAssetTarget(input.funnelId, input.originalName);
  fs.writeFileSync(target.targetPath, input.buffer);

  return finalizeFunnelAssetFile({
    funnelId: input.funnelId,
    target,
    sizeBytes: input.buffer.length,
    nodeId: input.nodeId,
    relativePath: input.relativePath,
    folder: input.folder,
    mimeType: input.mimeType,
    label: input.label,
    notes: input.notes,
    setAsCover: input.setAsCover,
  });
}

export function getFunnelAssetWithPath(
  funnelId: string,
  assetId: string,
): { record: FunnelAssetRecord; filePath: string } | null {
  const index = readIndex();
  const entry = index.items.find((i) => i.funnelId === funnelId && i.id === assetId);
  if (!entry) return null;
  const funnelDir = resolveSafeFunnelDir(funnelId);
  const filePath = path.resolve(funnelDir, path.basename(entry.storageKey));
  if (!filePath.startsWith(funnelDir + path.sep) || !fs.existsSync(filePath)) {
    return null;
  }
  return { record: stripStorageKey(entry), filePath };
}

export function readFunnelAssetTextPreview(
  funnelId: string,
  assetId: string,
): { content: string; truncated: boolean; record: FunnelAssetRecord } | null {
  const found = getFunnelAssetWithPath(funnelId, assetId);
  if (!found) return null;
  const ext = found.record.ext.toLowerCase();
  if (!TEXT_PREVIEW_EXTS.has(ext) && found.record.kind !== 'html' && found.record.kind !== 'text') {
    return null;
  }
  const MAX_PREVIEW = 250 * 1024;
  const fd = fs.openSync(found.filePath, 'r');
  try {
    const len = Math.min(found.record.sizeBytes, MAX_PREVIEW);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, 0);
    return {
      content: buf.toString('utf8'),
      truncated: found.record.sizeBytes > MAX_PREVIEW,
      record: found.record,
    };
  } finally {
    fs.closeSync(fd);
  }
}

export function updateFunnelAssetMeta(
  funnelId: string,
  assetId: string,
  patch: { nodeId?: string | null; label?: string; notes?: string; isCover?: boolean },
): FunnelAssetRecord | null {
  const index = readIndex();
  const entry = index.items.find((i) => i.funnelId === funnelId && i.id === assetId);
  if (!entry) return null;

  if (patch.nodeId !== undefined) {
    entry.nodeId = patch.nodeId || undefined;
    if (!entry.nodeId) entry.isCover = false;
  }
  if (typeof patch.label === 'string' && patch.label.trim()) {
    entry.label = patch.label.trim().slice(0, 120);
  }
  if (patch.notes !== undefined) {
    entry.notes = patch.notes;
  }
  if (patch.isCover === true && entry.nodeId) {
    for (const item of index.items) {
      if (item.funnelId === funnelId && item.nodeId === entry.nodeId) {
        item.isCover = false;
      }
    }
    entry.isCover = true;
  } else if (patch.isCover === false) {
    entry.isCover = false;
  }

  writeIndex(index);
  return stripStorageKey(entry);
}

export function deleteFunnelAsset(funnelId: string, assetId: string): boolean {
  const index = readIndex();
  const idx = index.items.findIndex((i) => i.funnelId === funnelId && i.id === assetId);
  if (idx < 0) return false;
  const [removed] = index.items.splice(idx, 1);
  writeIndex(index);
  try {
    const funnelDir = resolveSafeFunnelDir(funnelId);
    const filePath = path.resolve(funnelDir, path.basename(removed.storageKey));
    if (filePath.startsWith(funnelDir + path.sep) && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // ignore unlink failure
  }
  return true;
}

export interface FunnelAssetIntegrityReport {
  funnelId: string;
  total: number;
  okCount: number;
  missingCount: number;
  missing: Array<{
    id: string;
    label: string;
    originalName: string;
    nodeId?: string;
    kind: FunnelAssetKind;
    ext: string;
  }>;
}

export function auditFunnelAssetsIntegrity(funnelId: string): FunnelAssetIntegrityReport {
  const index = readIndex();
  const funnelItems = index.items.filter((i) => i.funnelId === funnelId);
  const funnelDir = resolveSafeFunnelDir(funnelId);
  const missing: FunnelAssetIntegrityReport['missing'] = [];
  let okCount = 0;

  for (const item of funnelItems) {
    const filePath = path.resolve(funnelDir, path.basename(item.storageKey));
    const exists = filePath.startsWith(funnelDir + path.sep) && fs.existsSync(filePath);
    if (exists) {
      okCount += 1;
    } else {
      missing.push({
        id: item.id,
        label: item.label,
        originalName: item.originalName,
        nodeId: item.nodeId,
        kind: item.kind,
        ext: item.ext,
      });
    }
  }

  return {
    funnelId,
    total: funnelItems.length,
    okCount,
    missingCount: missing.length,
    missing,
  };
}

export function purgeMissingFunnelAssetRecords(funnelId: string): {
  removedCount: number;
  remainingCount: number;
} {
  const index = readIndex();
  const funnelDir = resolveSafeFunnelDir(funnelId);
  let removedCount = 0;
  const kept = index.items.filter((item) => {
    if (item.funnelId !== funnelId) return true;
    const filePath = path.resolve(funnelDir, path.basename(item.storageKey));
    const exists = filePath.startsWith(funnelDir + path.sep) && fs.existsSync(filePath);
    if (!exists) {
      removedCount += 1;
      return false;
    }
    return true;
  });
  if (removedCount > 0) {
    index.items = kept;
    writeIndex(index);
  }
  const remainingCount = kept.filter((i) => i.funnelId === funnelId).length;
  return { removedCount, remainingCount };
}

/**
 * Replaces the physical binary of an existing asset record while preserving its ID,
 * node link, and cover flag — ideal for recovering missing files in 1 click.
 */
export function replaceFunnelAssetFile(params: {
  funnelId: string;
  assetId: string;
  originalName: string;
  mimeType?: string;
  buffer: Buffer;
}): FunnelAssetRecord | null {
  const index = readIndex();
  const idx = index.items.findIndex(
    (item) => item.funnelId === params.funnelId && item.id === params.assetId,
  );
  if (idx < 0) return null;

  const current = index.items[idx];
  const target = prepareFunnelAssetTarget(params.funnelId, params.originalName || current.originalName);
  fs.writeFileSync(target.targetPath, params.buffer);

  // Remove old file if it existed on disk with a different storageKey
  try {
    const funnelDir = resolveSafeFunnelDir(params.funnelId);
    const oldPath = path.resolve(funnelDir, path.basename(current.storageKey));
    if (
      oldPath !== target.targetPath &&
      oldPath.startsWith(funnelDir + path.sep) &&
      fs.existsSync(oldPath)
    ) {
      fs.rmSync(oldPath, { force: true });
    }
  } catch {
    // non-blocking cleanup
  }

  const resolvedMime = resolveMimeType(target.safeOriginal, params.mimeType);
  const nextKind = classifyAssetKind(target.safeOriginal, resolvedMime);
  const updated: StoredAssetEntry = {
    ...current,
    storageKey: target.storageKey,
    originalName: target.safeOriginal,
    ext: target.safeExt,
    mimeType: resolvedMime,
    kind: nextKind,
    inlineSafe: isInlineSafeExtension(target.safeExt),
    sizeBytes: params.buffer.byteLength,
  };
  index.items[idx] = updated;
  writeIndex(index);
  return stripStorageKey(updated);
}

export interface PackageFileEntry {
  relativePath: string;
  buffer: Buffer;
  mimeType?: string;
}

export interface PackageImportResult {
  funnel: Funnel;
  assetsImported: FunnelAssetRecord[];
  brainItemsImported: number;
  brainTasksImported: number;
  matchedToNodes: number;
  skippedFiles: string[];
}

function stripCommonRootPrefix(entries: PackageFileEntry[]): PackageFileEntry[] {
  const paths = entries.map((e) => e.relativePath);
  const firstSegs = new Set(paths.map((p) => p.split('/')[0]));
  const hasRootFunnelJson = paths.some((p) => p === 'funnel.json' || p === 'manifest.json');
  if (!hasRootFunnelJson && firstSegs.size === 1) {
    const root = [...firstSegs][0];
    const nestedFunnelJson = paths.some(
      (p) => p === `${root}/funnel.json` || p === `${root}/manifest.json`,
    );
    const allHavePrefix = paths.every((p) => p.startsWith(`${root}/`));
    if (nestedFunnelJson || allHavePrefix) {
      return entries.map((e) => ({
        ...e,
        relativePath: e.relativePath.slice(root.length + 1),
      })).filter((e) => e.relativePath.length > 0);
    }
  }
  return entries;
}

function inferNodeIdForPath(
  relPath: string,
  funnel: Funnel,
  explicitPathMap: Map<string, string>,
): string | undefined {
  const lower = relPath.toLowerCase();
  const baseName = path.posix.basename(lower);
  if (explicitPathMap.has(lower)) return explicitPathMap.get(lower);
  if (explicitPathMap.has(baseName)) return explicitPathMap.get(baseName);

  // Match folder or filename containing an exact node id (minimum 3 chars to avoid false hits)
  for (const node of funnel.nodes) {
    if (node.id.length < 3) continue;
    const idLow = node.id.toLowerCase();
    const segs = lower.split('/');
    if (segs.includes(idLow) || baseName.startsWith(`${idLow}_`) || baseName.startsWith(`${idLow}-`)) {
      return node.id;
    }
  }
  return undefined;
}

export function buildExplicitAssetMaps(funnel: Funnel): {
  explicitPathMap: Map<string, string>;
  preferredCoverPathByNode: Map<string, string>;
} {
  const explicitPathMap = new Map<string, string>();
  const preferredCoverPathByNode = new Map<string, string>();
  for (const node of funnel.nodes) {
    if (node.media) {
      const cleaned = sanitizeRelativePackagePath(node.media);
      if (cleaned) {
        explicitPathMap.set(cleaned.toLowerCase(), node.id);
        preferredCoverPathByNode.set(node.id, cleaned.toLowerCase());
      }
    }
    for (const c of node.dossier?.creatives ?? []) {
      if (c.assetPath) {
        const cleaned = sanitizeRelativePackagePath(c.assetPath);
        if (cleaned) {
          explicitPathMap.set(cleaned.toLowerCase(), node.id);
          if (!preferredCoverPathByNode.has(node.id)) {
            preferredCoverPathByNode.set(node.id, cleaned.toLowerCase());
          }
        }
      }
    }
    for (const s of node.dossier?.scripts ?? []) {
      if (s.filePath) {
        const cleaned = sanitizeRelativePackagePath(s.filePath);
        if (cleaned) explicitPathMap.set(cleaned.toLowerCase(), node.id);
      }
    }
  }
  return { explicitPathMap, preferredCoverPathByNode };
}

export function inferNodeIdForAssetPath(
  relPath: string,
  funnel: Funnel,
): { nodeId?: string; isPreferredCover: boolean } {
  const safePath = sanitizeRelativePackagePath(relPath);
  if (!safePath) return { isPreferredCover: false };
  const { explicitPathMap, preferredCoverPathByNode } = buildExplicitAssetMaps(funnel);
  const nodeId = inferNodeIdForPath(safePath, funnel, explicitPathMap);
  const isPreferredCover = Boolean(
    nodeId && preferredCoverPathByNode.get(nodeId) === safePath.toLowerCase(),
  );
  return { nodeId, isPreferredCover };
}

function importBrainArraysForFunnel(
  funnelId: string,
  rawItems: unknown,
  rawTasks: unknown,
): { brainItemsImported: number; brainTasksImported: number } {
  let brainItemsImported = 0;
  let brainTasksImported = 0;

  if (Array.isArray(rawItems)) {
    for (const it of rawItems.slice(0, 500)) {
      if (!it || typeof it !== 'object') continue;
      const rec = it as Record<string, unknown>;
      if (!rec.title) continue;
      createBrainItem({
        kind: (rec.kind as BrainItemKind) || 'note',
        title: String(rec.title),
        summary: typeof rec.summary === 'string' ? rec.summary : '',
        status: (rec.status as BrainItemStatus) || 'rascunho',
        funnelId,
        nodeId: typeof rec.nodeId === 'string' ? rec.nodeId : undefined,
        tags: Array.isArray(rec.tags) ? rec.tags.map(String) : ['pacote'],
        blocks: Array.isArray(rec.blocks) ? (rec.blocks as never) : undefined,
      });
      brainItemsImported += 1;
    }
  }

  if (Array.isArray(rawTasks)) {
    for (const t of rawTasks.slice(0, 500)) {
      if (!t || typeof t !== 'object') continue;
      const rec = t as Record<string, unknown>;
      if (!rec.title) continue;
      createBrainTask({
        title: String(rec.title),
        status: (rec.status as BrainTaskStatus) || 'todo',
        priority: (rec.priority as BrainTaskPriority) || 'media',
        funnelId,
        nodeId: typeof rec.nodeId === 'string' ? rec.nodeId : undefined,
        assigneeName: typeof rec.assigneeName === 'string' ? rec.assigneeName : undefined,
        dueDate: typeof rec.dueDate === 'string' ? rec.dueDate : undefined,
        description:
          typeof rec.description === 'string'
            ? rec.description
            : typeof rec.notes === 'string'
              ? rec.notes
              : undefined,
      });
      brainTasksImported += 1;
    }
  }

  return { brainItemsImported, brainTasksImported };
}

export async function initializeFunnelFromPackageJson(input: {
  funnelJson: Record<string, unknown>;
  brainItems?: unknown;
  brainTasks?: unknown;
}): Promise<{
  funnel: Funnel;
  brainItemsImported: number;
  brainTasksImported: number;
}> {
  const funnel = await importFunnelFromJson(input.funnelJson);
  const { brainItemsImported, brainTasksImported } = importBrainArraysForFunnel(
    funnel.id,
    input.brainItems,
    input.brainTasks,
  );
  return { funnel, brainItemsImported, brainTasksImported };
}

/**
 * Core importer used by both ZIP upload and programmatic package imports.
 * Accepts ANY file type inside `assets/`, `copy/`, or custom folders.
 */
export async function importFunnelPackageEntries(rawEntries: PackageFileEntry[]): Promise<PackageImportResult> {
  if (rawEntries.length === 0) {
    throw new Error('Pacote vazio. Envie uma pasta ou .zip contendo ao menos funnel.json.');
  }
  if (rawEntries.length > MAX_PACKAGE_FILES) {
    throw new Error(
      `O pacote contém ${rawEntries.length} arquivos, acima do limite de ${MAX_PACKAGE_FILES} por .ZIP. Use "Selecionar Pasta" para enviar lotes maiores com segurança.`,
    );
  }

  let totalBytes = 0;
  const cleanEntries: PackageFileEntry[] = [];
  const skippedFiles: string[] = [];

  for (const entry of rawEntries) {
    const safePath = sanitizeRelativePackagePath(entry.relativePath);
    if (!safePath) {
      skippedFiles.push(entry.relativePath);
      continue;
    }
    if (entry.buffer.length > MAX_SINGLE_ASSET_BYTES) {
      skippedFiles.push(`${safePath} (acima de ${MAX_SINGLE_ASSET_MB} MB)`);
      continue;
    }
    totalBytes += entry.buffer.length;
    if (totalBytes > MAX_PACKAGE_TOTAL_BYTES) {
      throw new Error(
        `O pacote excede o limite total de ${MAX_PACKAGE_TOTAL_MB} MB descompactado. Use "Selecionar Pasta" para enviar sem limite de tamanho total.`,
      );
    }
    cleanEntries.push({ ...entry, relativePath: safePath });
  }

  const normalizedEntries = stripCommonRootPrefix(cleanEntries);

  // Locate funnel.json (or manifest.json / first JSON containing nodes array)
  let funnelJsonEntry =
    normalizedEntries.find((e) => e.relativePath.toLowerCase() === 'funnel.json') ||
    normalizedEntries.find((e) => e.relativePath.toLowerCase() === 'manifest.json');

  if (!funnelJsonEntry) {
    funnelJsonEntry = normalizedEntries.find((e) => {
      if (!e.relativePath.toLowerCase().endsWith('.json') || e.relativePath.startsWith('brain/')) {
        return false;
      }
      try {
        const parsed = JSON.parse(e.buffer.toString('utf8')) as Record<string, unknown>;
        return Array.isArray(parsed?.nodes);
      } catch {
        return false;
      }
    });
  }

  if (!funnelJsonEntry) {
    throw new Error('Arquivo funnel.json (com "nodes") não encontrado na pasta ou .zip.');
  }

  let parsedFunnel: Record<string, unknown>;
  try {
    parsedFunnel = JSON.parse(funnelJsonEntry.buffer.toString('utf8')) as Record<string, unknown>;
  } catch {
    throw new Error('O arquivo funnel.json está com sintaxe JSON inválida.');
  }

  const funnel = await importFunnelFromJson(parsedFunnel);

  // Build explicit path -> nodeId map from node.media, creative.assetPath, script.filePath
  const { explicitPathMap, preferredCoverPathByNode } = buildExplicitAssetMaps(funnel);

  const assetsImported: FunnelAssetRecord[] = [];
  const coverByNode = new Map<string, string>();
  let matchedToNodes = 0;

  for (const entry of normalizedEntries) {
    const lower = entry.relativePath.toLowerCase();
    // Skip control files processed separately
    if (
      entry === funnelJsonEntry ||
      lower === 'readme.md' ||
      lower === 'brain/items.json' ||
      lower === 'brain/tasks.json'
    ) {
      continue;
    }
    if (entry.buffer.length === 0) continue;

    const linkedNodeId = inferNodeIdForPath(entry.relativePath, funnel, explicitPathMap);
    const isPreferredCover = Boolean(
      linkedNodeId && preferredCoverPathByNode.get(linkedNodeId) === lower,
    );

    const saved = saveFunnelAsset({
      funnelId: funnel.id,
      nodeId: linkedNodeId,
      relativePath: entry.relativePath,
      originalName: path.posix.basename(entry.relativePath),
      mimeType: entry.mimeType,
      buffer: entry.buffer,
      setAsCover: isPreferredCover,
    });
    assetsImported.push(saved);

    if (linkedNodeId) {
      matchedToNodes += 1;
      const canCover = saved.inlineSafe && (saved.kind === 'image' || saved.kind === 'video');
      if (isPreferredCover && canCover) {
        coverByNode.set(linkedNodeId, saved.id);
      } else if (!coverByNode.has(linkedNodeId) && canCover) {
        coverByNode.set(linkedNodeId, saved.id);
      }

      // If it's a copy/script markdown or txt file referenced by a dossier script, hydrate content inline
      if (saved.kind === 'text' && saved.sizeBytes <= 60 * 1024) {
        const targetNode = funnel.nodes.find((n) => n.id === linkedNodeId);
        if (targetNode?.dossier?.scripts) {
          const textContent = entry.buffer.toString('utf8');
          for (const sc of targetNode.dossier.scripts) {
            const scPath = sc.filePath ? sanitizeRelativePackagePath(sc.filePath)?.toLowerCase() : '';
            if (scPath === lower && !sc.content.trim()) {
              sc.content = textContent;
            }
          }
        }
      }
    }
  }

  // Persist coverAssetId onto nodes that gained an image/video creative
  if (coverByNode.size > 0) {
    let changed = false;
    for (const node of funnel.nodes) {
      const cov = coverByNode.get(node.id);
      if (cov && node.coverAssetId !== cov) {
        node.coverAssetId = cov;
        changed = true;
      }
    }
    if (changed) {
      await saveFunnel(funnel);
    }
  }

  // Optional brain/items.json and brain/tasks.json import
  let rawBrainItems: unknown;
  let rawBrainTasks: unknown;

  const brainItemsEntry = normalizedEntries.find((e) => e.relativePath.toLowerCase() === 'brain/items.json');
  if (brainItemsEntry) {
    try {
      rawBrainItems = JSON.parse(brainItemsEntry.buffer.toString('utf8'));
    } catch {
      skippedFiles.push('brain/items.json (JSON inválido)');
    }
  }

  const brainTasksEntry = normalizedEntries.find((e) => e.relativePath.toLowerCase() === 'brain/tasks.json');
  if (brainTasksEntry) {
    try {
      rawBrainTasks = JSON.parse(brainTasksEntry.buffer.toString('utf8'));
    } catch {
      skippedFiles.push('brain/tasks.json (JSON inválido)');
    }
  }

  const { brainItemsImported, brainTasksImported } = importBrainArraysForFunnel(
    funnel.id,
    rawBrainItems,
    rawBrainTasks,
  );

  return {
    funnel,
    assetsImported,
    brainItemsImported,
    brainTasksImported,
    matchedToNodes,
    skippedFiles,
  };
}

export async function importFunnelPackageZip(zipBuffer: Buffer): Promise<PackageImportResult> {
  if (!zipBuffer || zipBuffer.length === 0) {
    throw new Error('Arquivo ZIP vazio.');
  }
  const zip = await JSZip.loadAsync(zipBuffer);
  const fileNames = Object.keys(zip.files).filter((name) => !zip.files[name].dir);
  const validCandidateNames = fileNames.filter((name) => sanitizeRelativePackagePath(name) !== null);

  if (validCandidateNames.length > MAX_PACKAGE_FILES) {
    throw new Error(
      `O arquivo .ZIP contém ${validCandidateNames.length} arquivos, acima do limite de ${MAX_PACKAGE_FILES} por .ZIP. Use "Selecionar Pasta" para enviar lotes maiores com segurança.`,
    );
  }

  const entries: PackageFileEntry[] = [];
  let runningBytes = 0;

  for (const name of fileNames) {
    const file = zip.files[name];
    const safePath = sanitizeRelativePackagePath(name);
    if (!safePath) {
      entries.push({ relativePath: name, buffer: Buffer.alloc(0) });
      continue;
    }

    // Stream-like incremental extraction with total uncompressed cap (ZIP-bomb guard)
    const buf = await file.async('nodebuffer');
    if (buf.length > MAX_SINGLE_ASSET_BYTES) {
      // Keep placeholder entry so importFunnelPackageEntries skips and reports cleanly
      entries.push({ relativePath: name, buffer: buf });
      continue;
    }
    runningBytes += buf.length;
    if (runningBytes > MAX_PACKAGE_TOTAL_BYTES) {
      throw new Error(
        `O pacote descompactado excede o limite seguro de ${MAX_PACKAGE_TOTAL_MB} MB por .ZIP. Use "Selecionar Pasta" para enviar sem limite de tamanho total.`,
      );
    }
    entries.push({
      relativePath: name,
      buffer: buf,
    });
  }

  return importFunnelPackageEntries(entries);
}

/**
 * Generates a ready-to-use flexible boilerplate .zip that users (or external AIs)
 * can fill with ANY file type (images, videos, HTML pages, audio, PDFs, copy, etc.).
 */
export async function buildBoilerplateZip(): Promise<Buffer> {
  const zip = new JSZip();

  const readme = `# Boilerplate Universal de Funil (.zip ou Pasta)

Você pode subir esta pasta (ou compactada em .zip) direto no botão **Pacote ZIP** do VektorFunnel.
Tudo além do \`funnel.json\` é **opcional** — coloque literalmente **qualquer tipo de arquivo** em \`assets/\`:
imagens (.png, .jpg, .webp), vídeos (.mp4, .webm, .mov), áudios (.mp3, .wav, .ogg),
páginas HTML (.html), PDFs, planilhas, documentos, arquivos de design, etc.

## Estrutura sugerida (100% flexível)
- \`funnel.json\` — esqueleto do funil (fases, etapas, conexões, métricas base, dossiê).
- \`assets/criativos/\` — imagens e vídeos dos anúncios.
- \`assets/paginas/\` — prints das páginas ou arquivos \`.html\`.
- \`assets/videos/\` — VSLs, cortes, depoimentos em vídeo.
- \`assets/audios/\` — áudios de WhatsApp, URA ou locução.
- \`assets/docs/\` — PDFs, propostas, contratos, pesquisas.
- \`copy/\` — roteiros e textos (\`.md\`, \`.txt\`).
- \`brain/items.json\` e \`brain/tasks.json\` — opcional, já cria notas, decisões e tarefas ligadas ao funil.

## Como vincular um arquivo a um card específico
1. **Explícito no \`funnel.json\`**: coloque \`"media": "assets/criativos/ad-01.png"\` no nó (imagem ou vídeo vira capa automática do card no mapa!), ou \`"assetPath"\` nos criativos do \`dossier\`.
2. **Automático por nome/pasta**: salve dentro de \`assets/<id-do-no>/arquivo.ext\` ou comece o nome com \`<id-do-no>_\` (ex.: \`assets/criativos/n-meta_video.mp4\`).
3. Qualquer outro arquivo também é salvo no **Acervo do Funil** para consultar, visualizar e vincular depois!
`;

  const sampleFunnel = {
    name: 'Funil Modelo — Pacote Universal',
    description: 'Exemplo flexível com etapas, dossiê, mídia, copy e tarefas.',
    category: 'perpetuo',
    status: 'rascunho',
    mode: 'simulate',
    currency: 'BRL',
    nodes: [
      {
        id: 'n-meta',
        type: 'meta_ads',
        category: 'traffic',
        label: 'Meta Ads — Público Frio',
        subtitle: 'Campanha Principal',
        x: 60,
        y: 120,
        media: 'assets/criativos/n-meta_exemplo.svg',
        metrics: { visitors: 15000, conversionRate: 100, cost: 8500, revenue: 0 },
        dossier: {
          pageUrl: 'https://exemplo.com.br',
          creatives: [
            {
              id: 'cr-1',
              name: 'Anúncio Principal',
              format: 'video',
              hook: 'Você ainda faz esse processo na mão?',
              assetPath: 'assets/criativos/n-meta_exemplo.svg',
              status: 'ativo',
            },
          ],
          scripts: [],
          testHistory: [],
        },
      },
      {
        id: 'n-vsl',
        type: 'vsl',
        category: 'page',
        label: 'Página Principal / VSL',
        subtitle: 'assets/paginas/landing-exemplo.html',
        x: 420,
        y: 120,
        metrics: { visitors: 0, conversionRate: 18, cost: 0, revenue: 0 },
        dossier: {
          scripts: [
            {
              id: 'sc-1',
              title: 'Roteiro VSL',
              channel: 'vsl',
              filePath: 'copy/vsl-exemplo.md',
              content: '',
            },
          ],
          creatives: [],
          testHistory: [],
        },
      },
      {
        id: 'n-checkout',
        type: 'checkout',
        category: 'page',
        label: 'Checkout Principal',
        subtitle: 'Ticket R$ 297',
        x: 780,
        y: 120,
        metrics: { visitors: 0, conversionRate: 35, cost: 0, revenue: 0, avgTicket: 297 },
      },
      {
        id: 'n-compra',
        type: 'purchase',
        category: 'sales',
        label: 'Compra Aprovada',
        subtitle: 'Produto Core',
        x: 1140,
        y: 120,
        metrics: { visitors: 0, conversionRate: 100, cost: 0, revenue: 0, avgTicket: 297 },
      },
    ],
    edges: [
      { id: 'e-1', source: 'n-meta', target: 'n-vsl', label: 'Clique', conversionRate: 100, edgeKind: 'default' },
      { id: 'e-2', source: 'n-vsl', target: 'n-checkout', label: 'Foi pro Checkout', conversionRate: 18, edgeKind: 'positive' },
      { id: 'e-3', source: 'n-checkout', target: 'n-compra', label: 'Pagou', conversionRate: 35, edgeKind: 'positive' },
    ],
  };

  const sampleHtml = `<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><title>Exemplo de Página do Funil</title></head>
<body style="font-family:sans-serif;max-width:680px;margin:40px auto;padding:24px;color:#0f172a">
  <h1>Página de Exemplo (HTML real no Acervo)</h1>
  <p>Substitua este arquivo pelo HTML real da sua landing page, quiz ou VSL.</p>
  <button style="background:#2563eb;color:#fff;border:0;padding:12px 20px;border-radius:8px;font-weight:bold">Quero Conhecer</button>
</body>
</html>
`;

  const sampleSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450">
  <rect width="800" height="450" fill="#EFF6FF"/>
  <rect x="40" y="40" width="720" height="370" rx="20" fill="#FFFFFF" stroke="#BFDBFE" stroke-width="4"/>
  <text x="400" y="210" text-anchor="middle" font-family="sans-serif" font-size="36" font-weight="bold" fill="#1D4ED8">Criativo Exemplo</text>
  <text x="400" y="260" text-anchor="middle" font-family="sans-serif" font-size="20" fill="#475569">Substitua por .png, .jpg, .webp ou .mp4 real</text>
</svg>`;

  const sampleItems = [
    {
      kind: 'decision',
      title: 'Subir campanha com criativo em vídeo curto',
      summary: 'Priorizar teste com gancho direto antes de expandir orçamento.',
      status: 'aprovado',
      nodeId: 'n-meta',
      tags: ['criativo', 'teste'],
    },
  ];

  const sampleTasks = [
    {
      title: 'Revisar página HTML e vídeo da VSL',
      status: 'todo',
      priority: 'alta',
      nodeId: 'n-vsl',
    },
  ];

  zip.file('README.md', readme);
  zip.file('funnel.json', JSON.stringify(sampleFunnel, null, 2));
  zip.file('assets/criativos/n-meta_exemplo.svg', sampleSvg);
  zip.file('assets/paginas/n-vsl_landing-exemplo.html', sampleHtml);
  zip.file('assets/videos/LEIA-ME.txt', 'Coloque aqui seus arquivos .mp4, .webm, .mov etc.\n');
  zip.file('assets/audios/LEIA-ME.txt', 'Coloque aqui seus arquivos .mp3, .wav, .ogg, .m4a etc.\n');
  zip.file('assets/docs/LEIA-ME.txt', 'Coloque aqui PDFs, planilhas, contratos, apresentações etc.\n');
  zip.file('copy/vsl-exemplo.md', '# Roteiro da VSL\n\n## Gancho (0–30s)\nMostre a dor principal e a promessa clara.\n\n## Oferta\nApresente o produto, bônus e garantia.\n');
  zip.file('brain/items.json', JSON.stringify(sampleItems, null, 2));
  zip.file('brain/tasks.json', JSON.stringify(sampleTasks, null, 2));

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

/**
 * Exports an existing funnel + ALL real uploaded assets + linked Brain items/tasks
 * as a single portable .zip package following the exact same boilerplate.
 */
export async function exportFunnelPackageZip(funnelId: string): Promise<{ buffer: Buffer; filename: string } | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;

  const zip = new JSZip();
  const assets = listFunnelAssets(funnelId);
  const brain = getBrainState();
  const linkedItems = brain.items.filter((i) => i.funnelId === funnelId);
  const linkedTasks = brain.tasks.filter((t) => t.funnelId === funnelId);

  // Clean funnel JSON export (without PII leads)
  const { leads: _leads, recentEvents: _events, ...funnelBlueprint } = funnel;
  zip.file('funnel.json', JSON.stringify(funnelBlueprint, null, 2));
  zip.file('assets-manifest.json', JSON.stringify(assets, null, 2));

  // Add all real files preserving their relative paths safely
  for (const a of assets) {
    const found = getFunnelAssetWithPath(funnelId, a.id);
    if (!found) continue;
    const safeRel = sanitizeRelativePackagePath(a.relativePath) || `assets/${sanitizeDownloadFilename(a.originalName)}`;
    zip.file(safeRel, fs.readFileSync(found.filePath));
  }

  // Export dossier scripts into copy/
  for (const node of funnel.nodes) {
    for (const sc of node.dossier?.scripts ?? []) {
      const safeName = sanitizeDownloadFilename(`${node.id}_${sc.title}.md`);
      zip.file(`copy/${safeName}`, `# ${sc.title}\n\n${sc.content || ''}\n`);
    }
  }

  if (linkedItems.length > 0) {
    zip.file('brain/items.json', JSON.stringify(linkedItems, null, 2));
  }
  if (linkedTasks.length > 0) {
    zip.file('brain/tasks.json', JSON.stringify(linkedTasks, null, 2));
  }

  const slug = funnel.name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'funil';

  const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  return { buffer, filename: `pacote-${slug}.zip` };
}
