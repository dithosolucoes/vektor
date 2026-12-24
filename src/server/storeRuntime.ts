import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import type { BrandRecord, CompanyRecord, Funnel, ProductRecord } from '../shared/types.ts';
import { writeJsonAtomicSync } from './atomicJson.ts';
import {
  applySeedEnterpriseLinks,
  createInitialStoreData,
} from './storeSeed.ts';
import type { StoreData } from './storeTypes.ts';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const DATA_FILE = path.join(DATA_DIR, 'vektor-store.json');

let prismaClient: PrismaClient | null = null;

export function getPrisma(): PrismaClient | null {
  const connStr = process.env.DATABASE_URL?.trim();
  if (!connStr) return null;
  if (!prismaClient) {
    prismaClient = new PrismaClient();
  }
  return prismaClient;
}

let memoryStore: StoreData | null = null;

export function readFileStore(): StoreData {
  if (memoryStore) return memoryStore;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DATA_FILE)) {
      const seed = createInitialStoreData();
      writeJsonAtomicSync(DATA_FILE, seed, true);
      memoryStore = seed;
      return memoryStore;
    }
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    if (!Array.isArray(parsed.funnels)) throw new Error('Invalid store');
    // Ensure older stores gain leads array & fix cramped initial seed overlap cleanly
    let funnels = parsed.funnels.map((f) => {
      let nodes = f.nodes;
      if (f.id === 'fnl-vsl-perpetuo') {
        const n7 = nodes.find((n) => n.id === 'n7');
        const n8 = nodes.find((n) => n.id === 'n8');
        if (n7 && n8 && n8.y === 55 && n7.y === 230) {
          const coordMap: Record<string, { x: number; y: number }> = {
            n1: { x: 50, y: 65 },
            n2: { x: 35, y: 380 },
            n3: { x: 455, y: 35 },
            n4: { x: 800, y: 175 },
            n5: { x: 1150, y: 215 },
            n6: { x: 1122, y: 530 },
            n7: { x: 1550, y: 240 },
            n8: { x: 1570, y: -15 },
            n9: { x: 1930, y: 218 },
          };
          nodes = nodes.map((n) => (coordMap[n.id] ? { ...n, ...coordMap[n.id] } : n));
        }
      }
      return {
        ...f,
        nodes,
        leads: Array.isArray(f.leads) ? f.leads : [],
      };
    });

    const needsEnterpriseMigration = !Array.isArray(parsed.companies);
    let companies = Array.isArray(parsed.companies) ? parsed.companies : [];
    let brands = Array.isArray(parsed.brands) ? parsed.brands : [];
    let products = Array.isArray(parsed.products) ? parsed.products : [];

    if (needsEnterpriseMigration) {
      const migrated = applySeedEnterpriseLinks(funnels);
      companies = migrated.companies;
      brands = migrated.brands;
      products = migrated.products;
      funnels = migrated.funnels;
    }

    const hydrated: StoreData = {
      companies,
      brands,
      products,
      funnels,
      apiKeys: Array.isArray(parsed.apiKeys) ? parsed.apiKeys : createInitialStoreData().apiKeys,
      suppressionList: Array.isArray(parsed.suppressionList) ? parsed.suppressionList : [],
      outboundRules: Array.isArray(parsed.outboundRules) ? parsed.outboundRules : [],
      webhookLogs: Array.isArray(parsed.webhookLogs) ? parsed.webhookLogs : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    };
    memoryStore = hydrated;
    if (needsEnterpriseMigration) {
      writeFileStore(hydrated);
    }
    return memoryStore;
  } catch {
    const seed = createInitialStoreData();
    memoryStore = seed;
    return memoryStore;
  }
}

export function writeFileStore(data: StoreData): void {
  memoryStore = data;
  try {
    writeJsonAtomicSync(DATA_FILE, data, true);
  } catch (err) {
    console.error('Failed to persist store file:', err);
  }
}

/**
 * Reset in-memory store cache (used by tests)
 */
export function resetStoreCacheForTests(
  customFunnels?: Funnel[],
  customEnterprise?: {
    companies?: CompanyRecord[];
    brands?: BrandRecord[];
    products?: ProductRecord[];
  },
) {
  if (customFunnels) {
    memoryStore = {
      companies: customEnterprise?.companies ?? [],
      brands: customEnterprise?.brands ?? [],
      products: customEnterprise?.products ?? [],
      funnels: customFunnels,
      apiKeys: createInitialStoreData().apiKeys,
    };
  } else {
    memoryStore = null;
  }
}
