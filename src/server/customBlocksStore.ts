import path from 'node:path';
import type { FunnelBlockTemplate } from '../shared/funnelBlocks.ts';
import { readJsonSafeSync, writeJsonAtomicSync } from './atomicJson.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const BLOCKS_FILE = path.join(DATA_DIR, 'vektor-custom-blocks.json');

export function listCustomBlocks(): FunnelBlockTemplate[] {
  const parsed = readJsonSafeSync<unknown>(BLOCKS_FILE, []);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((b): b is FunnelBlockTemplate => Boolean(b && b.id && b.title && Array.isArray(b.nodes)))
    .map((b) => ({ ...b, isCustom: true }));
}

function writeCustomBlocks(blocks: FunnelBlockTemplate[]) {
  writeJsonAtomicSync(BLOCKS_FILE, blocks, true);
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
