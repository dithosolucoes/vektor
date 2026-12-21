import fs from 'node:fs';
import path from 'node:path';
import type { FunnelBlockTemplate } from '../shared/funnelBlocks.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const BLOCKS_FILE = path.join(DATA_DIR, 'vektor-custom-blocks.json');

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function listCustomBlocks(): FunnelBlockTemplate[] {
  try {
    if (!fs.existsSync(BLOCKS_FILE)) return [];
    const raw = fs.readFileSync(BLOCKS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((b): b is FunnelBlockTemplate => Boolean(b && b.id && b.title && Array.isArray(b.nodes)))
      .map((b) => ({ ...b, isCustom: true }));
  } catch {
    return [];
  }
}

function writeCustomBlocks(blocks: FunnelBlockTemplate[]) {
  ensureDir();
  fs.writeFileSync(BLOCKS_FILE, JSON.stringify(blocks, null, 2), 'utf8');
}

export function upsertCustomBlock(block: FunnelBlockTemplate): FunnelBlockTemplate[] {
  const existing = listCustomBlocks().filter((b) => b.id !== block.id);
  const next: FunnelBlockTemplate[] = [
    {
      ...block,
      isCustom: true,
      createdAt: block.createdAt ?? new Date().toISOString(),
    },
    ...existing,
  ].slice(0, 200);
  writeCustomBlocks(next);
  return next;
}

export function removeCustomBlock(blockId: string): FunnelBlockTemplate[] {
  const next = listCustomBlocks().filter((b) => b.id !== blockId);
  writeCustomBlocks(next);
  return next;
}
