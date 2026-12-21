import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  applyEcosystemSyncPlan,
  buildEcosystemSyncPreview,
  exportEcosystemZip,
  listEcosystemSnapshots,
  restoreEcosystemSnapshot,
} from '../src/server/ecosystemSync.ts';
import { getBrainState, resetBrainCacheForTests } from '../src/server/brainStore.ts';
import {
  listEnterpriseCatalog,
  listFunnels,
  resetStoreCacheForTests,
} from '../src/server/store.ts';

const STORE_FILE = path.resolve(process.cwd(), 'data/vektor-store.json');
const BRAIN_FILE = path.resolve(process.cwd(), 'data/vektor-brain.json');
const SNAPSHOT_DIR = path.resolve(process.cwd(), 'data/ecosystem-snapshots');

let priorStore: string | null = null;
let priorBrain: string | null = null;
let priorSnapshots: Set<string> = new Set();

beforeAll(() => {
  priorStore = fs.existsSync(STORE_FILE) ? fs.readFileSync(STORE_FILE, 'utf8') : null;
  priorBrain = fs.existsSync(BRAIN_FILE) ? fs.readFileSync(BRAIN_FILE, 'utf8') : null;
  priorSnapshots = fs.existsSync(SNAPSHOT_DIR)
    ? new Set(fs.readdirSync(SNAPSHOT_DIR))
    : new Set();
  resetStoreCacheForTests();
  resetBrainCacheForTests();
});

afterAll(() => {
  if (priorStore !== null) fs.writeFileSync(STORE_FILE, priorStore, 'utf8');
  else if (fs.existsSync(STORE_FILE)) fs.rmSync(STORE_FILE, { force: true });

  if (priorBrain !== null) fs.writeFileSync(BRAIN_FILE, priorBrain, 'utf8');
  else if (fs.existsSync(BRAIN_FILE)) fs.rmSync(BRAIN_FILE, { force: true });

  if (fs.existsSync(SNAPSHOT_DIR)) {
    for (const f of fs.readdirSync(SNAPSHOT_DIR)) {
      if (!priorSnapshots.has(f)) {
        fs.rmSync(path.join(SNAPSHOT_DIR, f), { force: true });
      }
    }
  }
  resetStoreCacheForTests();
  resetBrainCacheForTests();
});

async function makeZipBuffer(files: Record<string, string | object>): Promise<Buffer> {
  const zip = new JSZip();
  for (const [name, content] of Object.entries(files)) {
    zip.file(name, typeof content === 'string' ? content : JSON.stringify(content, null, 2));
  }
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('Macro-to-Micro Smart Ecosystem ZIP Sync', () => {
  it('previews without mutating, applies cleanly, detects diffs on re-upload, preserves existing data, and rolls back', async () => {
    const beforeCat = await listEnterpriseCatalog();
    const beforeFunnels = await listFunnels();
    const beforeBrain = getBrainState();

    const unique = `TestSync-${Date.now()}`;
    const compName = `Empresa ${unique}`;
    const brandName = `Marca ${unique}`;
    const prodName = `Produto ${unique}`;
    const funnelName = `Funil ${unique}`;
    const itemTitle = `Decisao ${unique}`;
    const taskTitle = `Tarefa ${unique}`;

    // 1. Build full macro-to-micro ZIP
    const zip1 = await makeZipBuffer({
      'workspace.json': {
        companies: [{ name: compName, segment: 'SaaS', color: '#111827' }],
        brands: [{ name: brandName, companyName: compName, positioning: 'Premium' }],
        products: [{ name: prodName, brandName, role: 'core', avgTicket: 497 }],
      },
      [`funnels/${unique}.json`]: {
        name: funnelName,
        brandName,
        category: 'lancamento',
        nodes: [
          {
            id: `n1-${unique}`,
            type: 'landing_page',
            category: 'page',
            label: 'Página de Captura',
            x: 100,
            y: 100,
          },
        ],
        edges: [],
      },
      'brain/items.json': [{ title: itemTitle, kind: 'decision', summary: 'V1 da decisão' }],
      'brain/tasks.json': [{ title: taskTitle, priority: 'alta', description: 'Executar checklist' }],
    });

    // 2. Preview MUST NOT mutate anything
    const preview1 = await buildEcosystemSyncPreview({
      zipBuffer: zip1,
      sourceLabel: 'ecossistema-v1.zip',
    });
    expect(preview1.detectedFormat).toBe('ecosystem_zip');
    expect(preview1.summary.create).toBe(6);
    expect(preview1.summary.conflict).toBe(0);
    expect((await listEnterpriseCatalog()).companies.length).toBe(beforeCat.companies.length);

    // 3. Apply creates entire macro->micro hierarchy
    const applied1 = await applyEcosystemSyncPlan({ planId: preview1.planId });
    expect(applied1.errors).toEqual([]);
    expect(applied1.created).toBe(6);
    expect(listEcosystemSnapshots().some((s) => s.id === applied1.snapshotId)).toBe(true);

    const afterCat1 = await listEnterpriseCatalog();
    const createdComp = afterCat1.companies.find((c) => c.name === compName);
    const createdBrand = afterCat1.brands.find((b) => b.name === brandName);
    const createdProd = afterCat1.products.find((p) => p.name === prodName);
    const createdFunnel = (await listFunnels()).find((f) => f.name === funnelName);
    expect(createdComp).toBeTruthy();
    expect(createdBrand?.companyId).toBe(createdComp?.id);
    expect(createdProd?.brandId).toBe(createdBrand?.id);
    expect(createdProd?.avgTicket).toBe(497);
    expect(createdFunnel?.brandId).toBe(createdBrand?.id);

    // 4. Re-upload partial ZIP changing ONLY product ticket (must keep identical items & NEVER delete others)
    const zip2 = await makeZipBuffer({
      'workspace.json': {
        companies: [{ name: compName, segment: 'SaaS', color: '#111827' }],
        products: [{ name: prodName, brandName, role: 'core', avgTicket: 997 }],
      },
    });
    const preview2 = await buildEcosystemSyncPreview({
      zipBuffer: zip2,
      sourceLabel: 'ajuste-ticket.zip',
    });
    expect(preview2.summary.keep).toBe(1); // company identical
    expect(preview2.summary.update).toBe(1); // product ticket changed
    const prodPlanItem = preview2.items.find((i) => i.entityType === 'product');
    expect(prodPlanItem?.diffs.some((d) => d.field === 'avgTicket' && d.before === 497 && d.after === 997)).toBe(true);

    const applied2 = await applyEcosystemSyncPlan({ planId: preview2.planId });
    expect(applied2.updated).toBe(1);
    expect(applied2.kept).toBe(1);
    const afterProd2 = (await listEnterpriseCatalog()).products.find((p) => p.name === prodName);
    expect(afterProd2?.avgTicket).toBe(997);
    // Funnel and brain items created earlier remain untouched
    expect((await listFunnels()).some((f) => f.name === funnelName)).toBe(true);

    // 5. Export full ecosystem ZIP (contains workspace.json + README.md + brain + funnels, NO PII leads)
    const exported = await exportEcosystemZip();
    const outZip = await JSZip.loadAsync(exported.buffer);
    expect(outZip.file('README.md')).toBeTruthy();
    expect(outZip.file('workspace.json')).toBeTruthy();
    expect(outZip.file('brain/items.json')).toBeTruthy();
    expect(outZip.file('brain/tasks.json')).toBeTruthy();
    const ws = JSON.parse(await outZip.file('workspace.json')!.async('text'));
    expect(ws.companies.some((c: { name: string }) => c.name === compName)).toBe(true);

    // 6. Rollback to snapshot BEFORE applied1 restores prior counts cleanly
    const restored = await restoreEcosystemSnapshot(applied1.snapshotId);
    expect(restored).toBe(true);
    const rolledCat = await listEnterpriseCatalog();
    expect(rolledCat.companies.some((c) => c.name === compName)).toBe(false);
    expect(rolledCat.products.some((p) => p.name === prodName)).toBe(false);
    expect(rolledCat.companies.length).toBe(beforeCat.companies.length);
    expect((await listFunnels()).length).toBeGreaterThanOrEqual(beforeFunnels.length);
    expect(getBrainState().items.length).toBeGreaterThanOrEqual(beforeBrain.items.length);
  });
});
