import { writeJsonAtomicSync } from './atomicJson.ts';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import type {
  EcosystemApplyResult,
  EcosystemItemResolution,
  EcosystemSnapshotSummary,
  EcosystemSyncPlan,
  SyncCandidateMatch,
  SyncFieldDiff,
  SyncPlanItem,
} from '../shared/ecosystemSyncTypes.ts';
import type {
  BrainItem,
  BrainItemKind,
  BrainItemStatus,
  BrainTask,
  BrainTaskPriority,
  BrainTaskStatus,
} from '../shared/brainTypes.ts';
import type {
  BrandRecord,
  CompanyRecord,
  Funnel,
  FunnelCategory,
  FunnelEdge,
  FunnelNode,
  FunnelStatus,
  ProductRecord,
  ValueLadderRole,
} from '../shared/types.ts';
import {
  createBrainItem,
  createBrainTask,
  exportBrainItemsAndTasksSnapshot,
  getBrainState,
  restoreBrainItemsAndTasksSnapshot,
  updateBrainItem,
  updateBrainTask,
} from './brainStore.ts';
import {
  MAX_PACKAGE_FILES,
  MAX_PACKAGE_TOTAL_BYTES,
  MAX_SINGLE_ASSET_BYTES,
  getFunnelAssetWithPath,
  inferNodeIdForAssetPath,
  listFunnelAssets,
  sanitizeRelativePackagePath,
  saveFunnelAsset,
} from './funnelPackage.ts';
import {
  createBrand,
  createCompany,
  createFunnel,
  createProduct,
  exportEcosystemSnapshotData,
  getFunnel,
  listEnterpriseCatalog,
  listFunnels,
  restoreEcosystemSnapshotData,
  saveFunnel,
  updateBrand,
  updateCompany,
  updateProduct,
  type EcosystemStoreSnapshot,
} from './store.ts';

const SNAPSHOT_DIR = path.resolve(process.cwd(), 'data', 'ecosystem-snapshots');
const PLAN_DIR = path.join(os.tmpdir(), 'vektor-ecosystem-sync-plans');
const PLAN_TTL_MS = 30 * 60 * 1000;
const MAX_SNAPSHOTS = 10;

interface StoredSnapshotFile {
  id: string;
  createdAt: string;
  label: string;
  store: EcosystemStoreSnapshot;
  brain: { items: BrainItem[]; tasks: BrainTask[] };
}

interface AssetEntryRef {
  relativePath: string;
  funnelKey?: string;
  funnelHintSlug?: string;
}

interface StagedPlanMeta {
  plan: EcosystemSyncPlan;
  zipPath: string;
  assetEntries: AssetEntryRef[];
}

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function slugify(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function safeJsonParse(raw: string): unknown {
  return JSON.parse(raw, (key, value) => {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      return undefined;
    }
    return value;
  });
}

function stripCommonRoot(paths: string[]): string {
  if (paths.length === 0) return '';
  const split = paths.map((p) => p.split('/'));
  if (split.some((parts) => parts.length < 2)) return '';
  const first = split[0][0];
  if (split.every((parts) => parts[0] === first)) {
    return `${first}/`;
  }
  return '';
}

function cleanupExpiredPlans(): void {
  try {
    if (!fs.existsSync(PLAN_DIR)) return;
    const now = Date.now();
    for (const file of fs.readdirSync(PLAN_DIR)) {
      if (!file.endsWith('.json')) continue;
      const metaPath = path.join(PLAN_DIR, file);
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as StagedPlanMeta;
        if (new Date(meta.plan.expiresAt).getTime() < now) {
          fs.rmSync(metaPath, { force: true });
          if (meta.zipPath && fs.existsSync(meta.zipPath)) {
            fs.rmSync(meta.zipPath, { force: true });
          }
        }
      } catch {
        fs.rmSync(metaPath, { force: true });
      }
    }
  } catch {
    // ignore cleanup failures
  }
}

function normalizeValForDiff(val: unknown): string {
  if (val === undefined || val === null || val === '') return '';
  if (Array.isArray(val)) return JSON.stringify(val);
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val).trim();
}

function buildDiffs(
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>,
  fields: Array<{ key: string; label: string }>,
): SyncFieldDiff[] {
  const diffs: SyncFieldDiff[] = [];
  for (const { key, label } of fields) {
    if (!(key in incoming) || incoming[key] === undefined) continue;
    const before = existing[key];
    const after = incoming[key];
    if (normalizeValForDiff(before) !== normalizeValForDiff(after)) {
      diffs.push({
        field: key,
        label,
        before: before ?? null,
        after: after ?? null,
      });
    }
  }
  return diffs;
}

const VALID_ROLES = new Set<ValueLadderRole>([
  'lead_magnet',
  'entry',
  'order_bump',
  'core',
  'upsell',
  'downsell',
  'recurring',
  'high_ticket',
]);

const VALID_PRODUCT_STATUS = new Set<ProductRecord['status']>([
  'ativo',
  'rascunho',
  'arquivado',
]);

const VALID_FUNNEL_CATEGORIES = new Set<FunnelCategory>([
  'trafego',
  'disparo',
  'lancamento',
  'perpetuo',
  'high_ticket',
  'ecommerce',
]);

const VALID_FUNNEL_STATUS = new Set<FunnelStatus>(['ativo', 'rascunho', 'pausado']);

const VALID_BRAIN_KINDS = new Set<BrainItemKind>([
  'idea',
  'asset',
  'document',
  'strategy',
  'decision',
  'reference',
  'learning',
  'playbook',
  'note',
]);

const VALID_BRAIN_STATUS = new Set<BrainItemStatus>([
  'captura',
  'rascunho',
  'revisao',
  'aprovado',
  'em_uso',
  'vencedor',
  'arquivado',
]);

const VALID_TASK_STATUS = new Set<BrainTaskStatus>([
  'backlog',
  'todo',
  'in_progress',
  'review',
  'done',
]);

const VALID_TASK_PRIORITY = new Set<BrainTaskPriority>([
  'baixa',
  'media',
  'alta',
  'urgente',
]);

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function asString(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const trimmed = v.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function asNumber(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function extractFolderHints(relPath: string): {
  companyHint?: string;
  brandHint?: string;
  funnelHint?: string;
} {
  const parts = relPath.split('/');
  let companyHint: string | undefined;
  let brandHint: string | undefined;
  let funnelHint: string | undefined;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const seg = slugify(parts[i]);
    if ((seg === 'empresas' || seg === 'empresa' || seg === 'companies') && parts[i + 1]) {
      companyHint = parts[i + 1];
    } else if ((seg === 'marcas' || seg === 'marca' || seg === 'brands') && parts[i + 1]) {
      brandHint = parts[i + 1];
    } else if ((seg === 'funis' || seg === 'funil' || seg === 'funnels') && parts[i + 1] && i + 1 < parts.length - 1) {
      funnelHint = parts[i + 1];
    }
  }
  return { companyHint, brandHint, funnelHint };
}

function sanitizeNodePatchForDiff(rawNode: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  const strKeys = ['id', 'label', 'subtitle', 'type', 'category', 'phase', 'url', 'notes', 'criteria', 'qaGate', 'exactMessage', 'owner', 'nextStep', 'productId'];
  for (const k of strKeys) {
    const v = asString(rawNode[k]);
    if (v !== undefined) clean[k] = v;
  }
  if (Array.isArray(rawNode.checklist)) {
    clean.checklist = rawNode.checklist.filter((x) => typeof x === 'string');
  }
  if (isRecord(rawNode.slaConfig)) clean.slaConfig = rawNode.slaConfig;
  if (isRecord(rawNode.offerState)) clean.offerState = rawNode.offerState;
  if (isRecord(rawNode.executionDossier)) clean.executionDossier = rawNode.executionDossier;
  if (typeof rawNode.x === 'number' && Number.isFinite(rawNode.x)) clean.x = rawNode.x;
  if (typeof rawNode.y === 'number' && Number.isFinite(rawNode.y)) clean.y = rawNode.y;
  // Rule of gold: never overwrite live metrics with zeros from a static ZIP
  if (isRecord(rawNode.metrics)) {
    const nonZero: Record<string, number> = {};
    for (const [mk, mv] of Object.entries(rawNode.metrics)) {
      if (typeof mv === 'number' && Number.isFinite(mv) && mv > 0) nonZero[mk] = mv;
    }
    if (Object.keys(nonZero).length > 0) clean.metrics = nonZero;
  }
  return clean;
}

export async function buildEcosystemSyncPreview(input: {
  zipBuffer: Buffer;
  sourceLabel: string;
}): Promise<EcosystemSyncPlan> {
  cleanupExpiredPlans();
  ensureDir(PLAN_DIR);

  const zip = await JSZip.loadAsync(input.zipBuffer);
  const allEntries = Object.values(zip.files).filter((f) => !f.dir);
  if (allEntries.length > MAX_PACKAGE_FILES) {
    throw new Error(`O ZIP excede o limite de ${MAX_PACKAGE_FILES} arquivos.`);
  }

  const sanitizedPaths: Array<{ entry: JSZip.JSZipObject; rawPath: string }> = [];
  const skippedFiles: string[] = [];
  let totalBytes = 0;

  for (const entry of allEntries) {
    const safe = sanitizeRelativePackagePath(entry.name);
    if (!safe) {
      skippedFiles.push(`${entry.name} (ignorado/inseguro)`);
      continue;
    }
    sanitizedPaths.push({ entry, rawPath: safe });
  }

  const prefix = stripCommonRoot(sanitizedPaths.map((p) => p.rawPath));
  const files = sanitizedPaths.map((p) => ({
    entry: p.entry,
    relativePath: prefix && p.rawPath.startsWith(prefix) ? p.rawPath.slice(prefix.length) : p.rawPath,
  }));

  const [catalog, existingFunnels] = await Promise.all([
    listEnterpriseCatalog(),
    listFunnels(),
  ]);
  const brain = getBrainState();

  const rawCompanies: Array<{ data: Record<string, unknown>; source: string }> = [];
  const rawBrands: Array<{ data: Record<string, unknown>; source: string; companyHint?: string }> = [];
  const rawProducts: Array<{ data: Record<string, unknown>; source: string; brandHint?: string }> = [];
  const rawFunnels: Array<{ data: Record<string, unknown>; source: string; companyHint?: string; brandHint?: string }> = [];
  const rawNodeUpdates: Array<{ data: Record<string, unknown>; source: string; funnelRef?: string }> = [];
  const rawBrainItems: Array<{ data: Record<string, unknown>; source: string }> = [];
  const rawBrainTasks: Array<{ data: Record<string, unknown>; source: string }> = [];
  const assetEntries: AssetEntryRef[] = [];

  let hasWorkspaceJson = false;
  let hasFolderHints = false;
  let hasEcosystemEntities = false;

  const readJsonEntry = async (entry: JSZip.JSZipObject, relPath: string): Promise<unknown | null> => {
    const buf = await entry.async('nodebuffer');
    totalBytes += buf.length;
    if (buf.length > MAX_SINGLE_ASSET_BYTES) {
      skippedFiles.push(`${relPath} (acima do limite individual)`);
      return null;
    }
    if (totalBytes > MAX_PACKAGE_TOTAL_BYTES) {
      throw new Error('O conteúdo descompactado excede o limite de segurança.');
    }
    try {
      return safeJsonParse(buf.toString('utf8'));
    } catch {
      skippedFiles.push(`${relPath} (JSON inválido)`);
      return null;
    }
  };

  for (const f of files) {
    const lower = f.relativePath.toLowerCase();
    const hints = extractFolderHints(f.relativePath);
    if (hints.companyHint || hints.brandHint || hints.funnelHint) {
      hasFolderHints = true;
    }

    if (!lower.endsWith('.json')) {
      if (
        !lower.endsWith('.md') &&
        !lower.endsWith('.txt') ||
        !['readme.md', 'readme.txt', 'instrucoes.txt'].includes(path.basename(lower))
      ) {
        assetEntries.push({
          relativePath: f.relativePath,
          funnelHintSlug: hints.funnelHint ? slugify(hints.funnelHint) : undefined,
        });
      }
      continue;
    }

    const parsed = await readJsonEntry(f.entry, f.relativePath);
    if (parsed === null) continue;

    // 1. Master workspace.json manifest
    if (lower === 'workspace.json' || lower === 'ecosystem.json') {
      hasWorkspaceJson = true;
      if (isRecord(parsed)) {
        if (Array.isArray(parsed.companies)) {
          for (const c of parsed.companies) if (isRecord(c)) rawCompanies.push({ data: c, source: f.relativePath });
        }
        if (Array.isArray(parsed.brands)) {
          for (const b of parsed.brands) if (isRecord(b)) rawBrands.push({ data: b, source: f.relativePath });
        }
        if (Array.isArray(parsed.products)) {
          for (const p of parsed.products) if (isRecord(p)) rawProducts.push({ data: p, source: f.relativePath });
        }
        if (Array.isArray(parsed.funnels)) {
          for (const fn of parsed.funnels) if (isRecord(fn)) rawFunnels.push({ data: fn, source: f.relativePath });
        }
        if (Array.isArray(parsed.nodes)) {
          for (const nd of parsed.nodes) if (isRecord(nd)) rawNodeUpdates.push({ data: nd, source: f.relativePath });
        }
        if (Array.isArray(parsed.brainItems)) {
          for (const bi of parsed.brainItems) if (isRecord(bi)) rawBrainItems.push({ data: bi, source: f.relativePath });
        }
        if (Array.isArray(parsed.brainTasks)) {
          for (const bt of parsed.brainTasks) if (isRecord(bt)) rawBrainTasks.push({ data: bt, source: f.relativePath });
        }
      }
      continue;
    }

    // 2. Standalone ecosystem JSON files
    if (lower === 'companies.json' || lower === 'ecosystem/companies.json' || lower === 'empresas.json') {
      hasEcosystemEntities = true;
      if (Array.isArray(parsed)) {
        for (const c of parsed) if (isRecord(c)) rawCompanies.push({ data: c, source: f.relativePath });
      }
      continue;
    }
    if (lower === 'brands.json' || lower === 'ecosystem/brands.json' || lower === 'marcas.json') {
      hasEcosystemEntities = true;
      if (Array.isArray(parsed)) {
        for (const b of parsed) if (isRecord(b)) rawBrands.push({ data: b, source: f.relativePath, companyHint: hints.companyHint });
      }
      continue;
    }
    if (lower === 'products.json' || lower === 'ecosystem/products.json' || lower === 'produtos.json') {
      hasEcosystemEntities = true;
      if (Array.isArray(parsed)) {
        for (const p of parsed) if (isRecord(p)) rawProducts.push({ data: p, source: f.relativePath, brandHint: hints.brandHint });
      }
      continue;
    }

    // 3. Brain files
    if (lower === 'brain/items.json' || lower.endsWith('/brain/items.json')) {
      const list = Array.isArray(parsed) ? parsed : isRecord(parsed) && Array.isArray(parsed.items) ? parsed.items : [];
      for (const bi of list) if (isRecord(bi)) rawBrainItems.push({ data: bi, source: f.relativePath });
      continue;
    }
    if (lower === 'brain/tasks.json' || lower.endsWith('/brain/tasks.json')) {
      const list = Array.isArray(parsed) ? parsed : isRecord(parsed) && Array.isArray(parsed.tasks) ? parsed.tasks : [];
      for (const bt of list) if (isRecord(bt)) rawBrainTasks.push({ data: bt, source: f.relativePath });
      continue;
    }

    // 4. Standalone node patch file
    if (lower === 'nodes.json' || lower.endsWith('/nodes.json')) {
      const list = Array.isArray(parsed) ? parsed : [];
      for (const nd of list) {
        if (isRecord(nd)) {
          rawNodeUpdates.push({ data: nd, source: f.relativePath, funnelRef: hints.funnelHint });
        }
      }
      continue;
    }

    // 5. Funnel JSON
    const obj = isRecord(parsed) && isRecord(parsed.funnel) ? parsed.funnel : isRecord(parsed) ? parsed : null;
    if (obj && (Array.isArray(obj.nodes) || lower.startsWith('funnels/') || lower === 'funnel.json')) {
      rawFunnels.push({
        data: obj,
        source: f.relativePath,
        companyHint: hints.companyHint,
        brandHint: hints.brandHint,
      });
      continue;
    }

    skippedFiles.push(`${f.relativePath} (JSON não reconhecido)`);
  }

  // Build cascading diff plan: Company -> Brand -> Product -> Funnel -> Node -> Brain Item -> Brain Task
  const items: SyncPlanItem[] = [];
  const companyKeyByIdOrSlug = new Map<string, { key: string; resolvedId?: string; name: string }>();
  const brandKeyByIdOrSlug = new Map<string, { key: string; resolvedId?: string; name: string; companyKey?: string }>();
  const funnelKeyByIdOrSlug = new Map<string, { key: string; resolvedId?: string; name: string }>();

  // --- COMPANIES ---
  rawCompanies.forEach((entry, idx) => {
    const c = entry.data;
    const name = asString(c.name) ?? `Empresa ${idx + 1}`;
    const incomingId = asString(c.id);
    const key = `company:${idx}`;
    const cleanIncoming: Record<string, unknown> = {
      name,
      ...(asString(c.segment) ? { segment: asString(c.segment) } : {}),
      ...(asString(c.cnpj) ? { cnpj: asString(c.cnpj) } : {}),
      ...(asString(c.website) ? { website: asString(c.website) } : {}),
      ...(asString(c.color) ? { color: asString(c.color) } : {}),
      ...(Array.isArray(c.ownerRoster)
        ? { ownerRoster: c.ownerRoster.filter((x): x is string => typeof x === 'string' && x.trim().length > 0) }
        : {}),
    };

    const byId = incomingId ? catalog.companies.find((x) => x.id === incomingId) : undefined;
    const bySlug = catalog.companies.filter((x) => slugify(x.name) === slugify(name));

    let action: SyncPlanItem['action'] = 'create';
    let defaultResolution: SyncPlanItem['defaultResolution'] = 'create';
    let matchedId: string | undefined;
    let matchedBy: SyncPlanItem['matchedBy'] = 'none';
    let candidateMatches: SyncCandidateMatch[] | undefined;
    let diffs: SyncFieldDiff[] = [];
    let reason = 'Empresa nova — será criada.';

    if (byId) {
      matchedId = byId.id;
      matchedBy = 'id';
      diffs = buildDiffs(byId as unknown as Record<string, unknown>, cleanIncoming, [
        { key: 'name', label: 'Nome' },
        { key: 'segment', label: 'Segmento' },
        { key: 'cnpj', label: 'CNPJ' },
        { key: 'website', label: 'Site' },
        { key: 'color', label: 'Cor' },
        { key: 'ownerRoster', label: 'Responsáveis' },
      ]);
      if (diffs.length === 0) {
        action = 'keep';
        defaultResolution = 'skip';
        reason = 'Idêntica à empresa já cadastrada (ID).';
      } else {
        action = 'update';
        defaultResolution = 'update';
        reason = `${diffs.length} campo(s) atualizado(s) (casou por ID).`;
      }
    } else if (bySlug.length === 1) {
      const m = bySlug[0];
      matchedId = m.id;
      matchedBy = 'slug';
      diffs = buildDiffs(m as unknown as Record<string, unknown>, cleanIncoming, [
        { key: 'name', label: 'Nome' },
        { key: 'segment', label: 'Segmento' },
        { key: 'cnpj', label: 'CNPJ' },
        { key: 'website', label: 'Site' },
        { key: 'color', label: 'Cor' },
        { key: 'ownerRoster', label: 'Responsáveis' },
      ]);
      if (diffs.length === 0) {
        action = 'keep';
        defaultResolution = 'skip';
        reason = 'Idêntica à empresa já cadastrada (nome).';
      } else {
        action = 'update';
        defaultResolution = 'update';
        reason = `${diffs.length} campo(s) diferente(s) (casou por nome).`;
      }
    } else if (bySlug.length > 1) {
      action = 'conflict';
      defaultResolution = 'skip';
      candidateMatches = bySlug.map((m) => ({ id: m.id, label: m.name, hint: m.segment ?? m.id }));
      reason = `Encontradas ${bySlug.length} empresas com nome parecido — escolha uma.`;
    }

    items.push({
      key,
      entityType: 'company',
      label: name,
      hierarchyPath: name,
      incomingId,
      matchedId,
      matchedBy,
      candidateMatches,
      action,
      defaultResolution,
      reason,
      diffs,
      incoming: cleanIncoming,
    });

    if (incomingId) companyKeyByIdOrSlug.set(incomingId, { key, resolvedId: matchedId, name });
    companyKeyByIdOrSlug.set(slugify(name), { key, resolvedId: matchedId, name });
  });

  // --- BRANDS ---
  rawBrands.forEach((entry, idx) => {
    const b = entry.data;
    const name = asString(b.name) ?? `Marca ${idx + 1}`;
    const incomingId = asString(b.id);
    const key = `brand:${idx}`;
    const incomingCompRef = asString(b.companyId) ?? asString(b.companyName) ?? entry.companyHint;
    const compMatchFromPlan = incomingCompRef
      ? companyKeyByIdOrSlug.get(incomingCompRef) ?? companyKeyByIdOrSlug.get(slugify(incomingCompRef))
      : undefined;
    const existingComp =
      !compMatchFromPlan && incomingCompRef
        ? catalog.companies.find(
            (c) => c.id === incomingCompRef || slugify(c.name) === slugify(incomingCompRef),
          )
        : undefined;
    const resolvedCompId = compMatchFromPlan?.resolvedId ?? existingComp?.id;
    const parentCompanyName = compMatchFromPlan?.name ?? existingComp?.name ?? incomingCompRef;

    const cleanIncoming: Record<string, unknown> = {
      name,
      ...(resolvedCompId ? { companyId: resolvedCompId } : {}),
      ...(asString(b.positioning) ? { positioning: asString(b.positioning) } : {}),
      ...(asString(b.toneOfVoice) ? { toneOfVoice: asString(b.toneOfVoice) } : {}),
      ...(asString(b.website) ? { website: asString(b.website) } : {}),
      ...(Array.isArray(b.ownerRoster)
        ? { ownerRoster: b.ownerRoster.filter((x): x is string => typeof x === 'string' && x.trim().length > 0) }
        : {}),
      ...(Array.isArray(b.playbooks) ? { playbooks: b.playbooks } : {}),
    };

    const byId = incomingId ? catalog.brands.find((x) => x.id === incomingId) : undefined;
    const sameSlugAll = catalog.brands.filter((x) => slugify(x.name) === slugify(name));
    const scopedSlug = resolvedCompId
      ? sameSlugAll.filter((x) => x.companyId === resolvedCompId)
      : sameSlugAll;

    let action: SyncPlanItem['action'] = 'create';
    let defaultResolution: SyncPlanItem['defaultResolution'] = 'create';
    let matchedId: string | undefined;
    let matchedBy: SyncPlanItem['matchedBy'] = 'none';
    let candidateMatches: SyncCandidateMatch[] | undefined;
    let diffs: SyncFieldDiff[] = [];
    let reason = 'Marca nova — será criada.';

    if (byId) {
      matchedId = byId.id;
      matchedBy = 'id';
      diffs = buildDiffs(byId as unknown as Record<string, unknown>, cleanIncoming, [
        { key: 'name', label: 'Nome' },
        { key: 'positioning', label: 'Posicionamento' },
        { key: 'toneOfVoice', label: 'Tom de voz' },
        { key: 'website', label: 'Site' },
        { key: 'ownerRoster', label: 'Responsáveis' },
        { key: 'playbooks', label: 'Playbooks' },
      ]);
      action = diffs.length === 0 ? 'keep' : 'update';
      defaultResolution = diffs.length === 0 ? 'skip' : 'update';
      reason = diffs.length === 0 ? 'Idêntica à marca existente (ID).' : `${diffs.length} campo(s) atualizado(s) (ID).`;
    } else if (scopedSlug.length === 1) {
      const m = scopedSlug[0];
      matchedId = m.id;
      matchedBy = 'slug';
      diffs = buildDiffs(m as unknown as Record<string, unknown>, cleanIncoming, [
        { key: 'name', label: 'Nome' },
        { key: 'positioning', label: 'Posicionamento' },
        { key: 'toneOfVoice', label: 'Tom de voz' },
        { key: 'website', label: 'Site' },
        { key: 'ownerRoster', label: 'Responsáveis' },
        { key: 'playbooks', label: 'Playbooks' },
      ]);
      action = diffs.length === 0 ? 'keep' : 'update';
      defaultResolution = diffs.length === 0 ? 'skip' : 'update';
      reason = diffs.length === 0 ? 'Idêntica à marca existente (nome).' : `${diffs.length} campo(s) diferente(s) (nome).`;
    } else if (sameSlugAll.length > 0) {
      action = 'conflict';
      defaultResolution = 'skip';
      candidateMatches = sameSlugAll.map((m) => {
        const comp = catalog.companies.find((c) => c.id === m.companyId);
        return { id: m.id, label: m.name, hint: comp ? `Empresa: ${comp.name}` : m.id };
      });
      reason = 'Nome de marca encontrado em outra empresa ou duplicado — confirme.';
    } else if (!resolvedCompId && !compMatchFromPlan && catalog.companies.length === 0) {
      reason = 'Será criada (uma empresa padrão será gerada se necessário).';
    }

    items.push({
      key,
      entityType: 'brand',
      label: name,
      hierarchyPath: parentCompanyName ? `${parentCompanyName} › ${name}` : name,
      incomingId,
      matchedId,
      matchedBy,
      candidateMatches,
      action,
      defaultResolution,
      reason,
      diffs,
      parentCompanyKey: compMatchFromPlan?.key,
      incoming: cleanIncoming,
    });

    if (incomingId) brandKeyByIdOrSlug.set(incomingId, { key, resolvedId: matchedId, name, companyKey: compMatchFromPlan?.key });
    brandKeyByIdOrSlug.set(slugify(name), { key, resolvedId: matchedId, name, companyKey: compMatchFromPlan?.key });
  });

  // --- PRODUCTS ---
  rawProducts.forEach((entry, idx) => {
    const p = entry.data;
    const name = asString(p.name) ?? `Produto ${idx + 1}`;
    const incomingId = asString(p.id);
    const key = `product:${idx}`;
    const incomingBrandRef = asString(p.brandId) ?? asString(p.brandName) ?? entry.brandHint;
    const brandMatchFromPlan = incomingBrandRef
      ? brandKeyByIdOrSlug.get(incomingBrandRef) ?? brandKeyByIdOrSlug.get(slugify(incomingBrandRef))
      : undefined;
    const existingBrand =
      !brandMatchFromPlan && incomingBrandRef
        ? catalog.brands.find(
            (b) => b.id === incomingBrandRef || slugify(b.name) === slugify(incomingBrandRef),
          )
        : undefined;
    const resolvedBrandId = brandMatchFromPlan?.resolvedId ?? existingBrand?.id;
    const brandLabel = brandMatchFromPlan?.name ?? existingBrand?.name ?? incomingBrandRef;

    const rawRole = asString(p.role) as ValueLadderRole | undefined;
    const rawStatus = asString(p.status) as ProductRecord['status'] | undefined;
    const cleanIncoming: Record<string, unknown> = {
      name,
      ...(resolvedBrandId ? { brandId: resolvedBrandId } : {}),
      role: rawRole && VALID_ROLES.has(rawRole) ? rawRole : 'core',
      ...(asNumber(p.avgTicket) !== undefined ? { avgTicket: Math.max(0, asNumber(p.avgTicket)!) } : {}),
      ...(asNumber(p.unitCost) !== undefined ? { unitCost: Math.max(0, asNumber(p.unitCost)!) } : {}),
      ...(asString(p.platform) ? { platform: asString(p.platform) } : {}),
      ...(asString(p.checkoutUrl) ? { checkoutUrl: asString(p.checkoutUrl) } : {}),
      ...(asString(p.description) ? { description: asString(p.description) } : {}),
      status: rawStatus && VALID_PRODUCT_STATUS.has(rawStatus) ? rawStatus : 'ativo',
    };

    const byId = incomingId ? catalog.products.find((x) => x.id === incomingId) : undefined;
    const sameSlugAll = catalog.products.filter((x) => slugify(x.name) === slugify(name));
    const scopedSlug = resolvedBrandId
      ? sameSlugAll.filter((x) => x.brandId === resolvedBrandId)
      : sameSlugAll;

    let action: SyncPlanItem['action'] = 'create';
    let defaultResolution: SyncPlanItem['defaultResolution'] = 'create';
    let matchedId: string | undefined;
    let matchedBy: SyncPlanItem['matchedBy'] = 'none';
    let candidateMatches: SyncCandidateMatch[] | undefined;
    let diffs: SyncFieldDiff[] = [];
    let reason = 'Produto novo — será criado.';

    const productDiffFields = [
      { key: 'name', label: 'Nome' },
      { key: 'role', label: 'Papel na escada' },
      { key: 'avgTicket', label: 'Ticket médio' },
      { key: 'unitCost', label: 'Custo unitário' },
      { key: 'platform', label: 'Plataforma' },
      { key: 'checkoutUrl', label: 'Checkout' },
      { key: 'description', label: 'Descrição' },
      { key: 'status', label: 'Status' },
    ];

    if (byId) {
      matchedId = byId.id;
      matchedBy = 'id';
      diffs = buildDiffs(byId as unknown as Record<string, unknown>, cleanIncoming, productDiffFields);
      action = diffs.length === 0 ? 'keep' : 'update';
      defaultResolution = diffs.length === 0 ? 'skip' : 'update';
      reason = diffs.length === 0 ? 'Idêntico ao produto existente (ID).' : `${diffs.length} campo(s) atualizado(s) (ID).`;
    } else if (scopedSlug.length === 1) {
      const m = scopedSlug[0];
      matchedId = m.id;
      matchedBy = 'slug';
      diffs = buildDiffs(m as unknown as Record<string, unknown>, cleanIncoming, productDiffFields);
      action = diffs.length === 0 ? 'keep' : 'update';
      defaultResolution = diffs.length === 0 ? 'skip' : 'update';
      reason = diffs.length === 0 ? 'Idêntico ao produto existente (nome).' : `${diffs.length} campo(s) diferente(s) (nome).`;
    } else if (sameSlugAll.length > 0) {
      action = 'conflict';
      defaultResolution = 'skip';
      candidateMatches = sameSlugAll.map((m) => {
        const b = catalog.brands.find((br) => br.id === m.brandId);
        return { id: m.id, label: m.name, hint: `${b ? b.name + ' · ' : ''}R$ ${m.avgTicket}` };
      });
      reason = 'Produto com nome parecido encontrado — escolha qual atualizar.';
    }

    items.push({
      key,
      entityType: 'product',
      label: name,
      hierarchyPath: brandLabel ? `${brandLabel} › ${name}` : name,
      incomingId,
      matchedId,
      matchedBy,
      candidateMatches,
      action,
      defaultResolution,
      reason,
      diffs,
      parentBrandKey: brandMatchFromPlan?.key,
      incoming: cleanIncoming,
    });
  });

  // --- FUNNELS (+ node-level diff for matched funnels) ---
  rawFunnels.forEach((entry, idx) => {
    const f = entry.data;
    const name = asString(f.name) ?? `Funil ${idx + 1}`;
    const incomingId = asString(f.id);
    const key = `funnel:${idx}`;
    const incomingBrandRef = asString(f.brandId) ?? asString(f.brandName) ?? entry.brandHint;
    const brandMatchFromPlan = incomingBrandRef
      ? brandKeyByIdOrSlug.get(incomingBrandRef) ?? brandKeyByIdOrSlug.get(slugify(incomingBrandRef))
      : undefined;
    const existingBrand =
      !brandMatchFromPlan && incomingBrandRef
        ? catalog.brands.find(
            (b) => b.id === incomingBrandRef || slugify(b.name) === slugify(incomingBrandRef),
          )
        : undefined;
    const resolvedBrandId = brandMatchFromPlan?.resolvedId ?? existingBrand?.id;
    const brandLabel = brandMatchFromPlan?.name ?? existingBrand?.name;

    const rawCat = asString(f.category) as FunnelCategory | undefined;
    const rawStatus = asString(f.status) as FunnelStatus | undefined;
    const incomingNodes = Array.isArray(f.nodes) ? (f.nodes.filter(isRecord) as Record<string, unknown>[]) : [];
    const incomingEdges = Array.isArray(f.edges) ? (f.edges.filter(isRecord) as Record<string, unknown>[]) : [];
    const incomingZones = Array.isArray(f.zones) ? f.zones.filter(isRecord) : undefined;

    const cleanIncoming: Record<string, unknown> = {
      name,
      ...(asString(f.description) ? { description: asString(f.description) } : {}),
      category: rawCat && VALID_FUNNEL_CATEGORIES.has(rawCat) ? rawCat : 'trafego',
      status: rawStatus && VALID_FUNNEL_STATUS.has(rawStatus) ? rawStatus : 'ativo',
      ...(resolvedBrandId ? { brandId: resolvedBrandId } : {}),
      nodes: incomingNodes,
      edges: incomingEdges,
      ...(incomingZones ? { zones: incomingZones } : {}),
      ...(asString(f.parentFunnelId) ? { parentFunnelId: asString(f.parentFunnelId) } : {}),
      ...(asString(f.ownerEntityType) ? { ownerEntityType: asString(f.ownerEntityType) } : {}),
      ...(asString(f.ownerEntityId) ? { ownerEntityId: asString(f.ownerEntityId) } : {}),
      ...(asString(f.ownerEntityLabel) ? { ownerEntityLabel: asString(f.ownerEntityLabel) } : {}),
    };

    const byId = incomingId ? existingFunnels.find((x) => x.id === incomingId) : undefined;
    const sameSlugAll = existingFunnels.filter((x) => slugify(x.name) === slugify(name));
    const scopedSlug = resolvedBrandId
      ? sameSlugAll.filter((x) => x.brandId === resolvedBrandId)
      : sameSlugAll;

    let action: SyncPlanItem['action'] = 'create';
    let defaultResolution: SyncPlanItem['defaultResolution'] = 'create';
    let matchedFunnel: Funnel | undefined;
    let matchedBy: SyncPlanItem['matchedBy'] = 'none';
    let candidateMatches: SyncCandidateMatch[] | undefined;
    let diffs: SyncFieldDiff[] = [];
    let reason = `Funil novo (${incomingNodes.length} etapas) — será criado.`;

    if (byId) {
      matchedFunnel = byId;
      matchedBy = 'id';
    } else if (scopedSlug.length === 1) {
      matchedFunnel = scopedSlug[0];
      matchedBy = 'slug';
    } else if (sameSlugAll.length > 1) {
      action = 'conflict';
      defaultResolution = 'skip';
      candidateMatches = sameSlugAll.map((m) => ({
        id: m.id,
        label: m.name,
        hint: `${m.nodes.length} etapas`,
      }));
      reason = `Encontrados ${sameSlugAll.length} funis com nome parecido — escolha qual atualizar.`;
    }

    if (matchedFunnel) {
      diffs = buildDiffs(matchedFunnel as unknown as Record<string, unknown>, cleanIncoming, [
        { key: 'name', label: 'Nome' },
        { key: 'description', label: 'Descrição' },
        { key: 'category', label: 'Categoria' },
        { key: 'status', label: 'Status' },
      ]);

      // Calculate node-level changes (add/update only, NEVER delete!)
      let nodesToCreate = 0;
      let nodesToUpdate = 0;
      for (const nd of incomingNodes) {
        const nid = asString(nd.id);
        const nlabel = asString(nd.label) ?? '';
        const existingNode =
          (nid ? matchedFunnel.nodes.find((x) => x.id === nid) : undefined) ??
          matchedFunnel.nodes.find((x) => slugify(x.label) === slugify(nlabel));
        if (!existingNode) {
          nodesToCreate += 1;
        } else {
          const patch = sanitizeNodePatchForDiff(nd);
          const ndDiffs = buildDiffs(existingNode as unknown as Record<string, unknown>, patch, [
            { key: 'label', label: 'Título' },
            { key: 'subtitle', label: 'Subtítulo' },
            { key: 'phase', label: 'Fase' },
            { key: 'url', label: 'URL' },
            { key: 'notes', label: 'Notas' },
            { key: 'criteria', label: 'Critério' },
            { key: 'qaGate', label: 'QA Gate' },
            { key: 'exactMessage', label: 'Mensagem' },
            { key: 'owner', label: 'Responsável' },
            { key: 'nextStep', label: 'Próximo passo' },
            { key: 'checklist', label: 'Checklist' },
          ]);
          if (ndDiffs.length > 0) nodesToUpdate += 1;
        }
      }

      if (nodesToCreate > 0) {
        diffs.push({
          field: 'nodes_add',
          label: 'Novas etapas',
          before: matchedFunnel.nodes.length,
          after: matchedFunnel.nodes.length + nodesToCreate,
        });
      }
      if (nodesToUpdate > 0) {
        diffs.push({
          field: 'nodes_update',
          label: 'Etapas atualizadas',
          before: 0,
          after: nodesToUpdate,
        });
      }

      if (diffs.length === 0) {
        action = 'keep';
        defaultResolution = 'skip';
        reason = 'Estrutura idêntica ao funil existente (nenhuma etapa removida).';
      } else {
        action = 'update';
        defaultResolution = 'update';
        reason = `Mesclagem segura: ${nodesToCreate} nova(s), ${nodesToUpdate} etapa(s) alterada(s). Nada será apagado.`;
      }
    }

    items.push({
      key,
      entityType: 'funnel',
      label: name,
      hierarchyPath: brandLabel ? `${brandLabel} › ${name}` : name,
      incomingId,
      matchedId: matchedFunnel?.id,
      matchedBy,
      candidateMatches,
      action,
      defaultResolution,
      reason,
      diffs,
      parentBrandKey: brandMatchFromPlan?.key,
      incoming: cleanIncoming,
    });

    if (incomingId) funnelKeyByIdOrSlug.set(incomingId, { key, resolvedId: matchedFunnel?.id, name });
    funnelKeyByIdOrSlug.set(slugify(name), { key, resolvedId: matchedFunnel?.id, name });
    funnelKeyByIdOrSlug.set(slugify(path.basename(entry.source, '.json')), {
      key,
      resolvedId: matchedFunnel?.id,
      name,
    });
  });

  // --- STANDALONE NODE PATCHES (nodes.json) ---
  rawNodeUpdates.forEach((entry, idx) => {
    const nd = entry.data;
    const label = asString(nd.label) ?? asString(nd.id) ?? `Etapa ${idx + 1}`;
    const incomingId = asString(nd.id);
    const funnelRef = asString(nd.funnelId) ?? asString(nd.funnelName) ?? entry.funnelRef;
    const fMatch = funnelRef
      ? funnelKeyByIdOrSlug.get(funnelRef) ?? funnelKeyByIdOrSlug.get(slugify(funnelRef))
      : undefined;
    const targetFunnel =
      (fMatch?.resolvedId ? existingFunnels.find((x) => x.id === fMatch.resolvedId) : undefined) ??
      (funnelRef
        ? existingFunnels.find((x) => x.id === funnelRef || slugify(x.name) === slugify(funnelRef))
        : undefined) ??
      (existingFunnels.length === 1 ? existingFunnels[0] : undefined);

    const key = `node:${idx}`;
    const patch = sanitizeNodePatchForDiff(nd);
    if (!targetFunnel) {
      items.push({
        key,
        entityType: 'node',
        label,
        hierarchyPath: funnelRef ? `${funnelRef} › ${label}` : label,
        incomingId,
        matchedBy: 'none',
        action: 'conflict',
        defaultResolution: 'skip',
        candidateMatches: existingFunnels.slice(0, 8).map((fn) => ({
          id: fn.id,
          label: fn.name,
          hint: `${fn.nodes.length} etapas`,
        })),
        reason: 'Funil de destino não identificado — escolha ou ignore.',
        diffs: [],
        parentFunnelKey: fMatch?.key,
        incoming: { ...patch, funnelId: funnelRef },
      });
      return;
    }

    const existingNode =
      (incomingId ? targetFunnel.nodes.find((x) => x.id === incomingId) : undefined) ??
      targetFunnel.nodes.find((x) => slugify(x.label) === slugify(label));

    if (!existingNode) {
      items.push({
        key,
        entityType: 'node',
        label,
        hierarchyPath: `${targetFunnel.name} › ${label}`,
        incomingId,
        matchedId: undefined,
        matchedBy: 'none',
        action: 'create',
        defaultResolution: 'create',
        reason: `Nova etapa será adicionada em "${targetFunnel.name}".`,
        diffs: [],
        parentFunnelKey: fMatch?.key,
        incoming: { ...patch, funnelId: targetFunnel.id },
      });
    } else {
      const diffs = buildDiffs(existingNode as unknown as Record<string, unknown>, patch, [
        { key: 'label', label: 'Título' },
        { key: 'subtitle', label: 'Subtítulo' },
        { key: 'phase', label: 'Fase' },
        { key: 'url', label: 'URL' },
        { key: 'notes', label: 'Notas' },
        { key: 'criteria', label: 'Critério' },
        { key: 'qaGate', label: 'QA Gate' },
        { key: 'exactMessage', label: 'Mensagem' },
        { key: 'owner', label: 'Responsável' },
        { key: 'nextStep', label: 'Próximo passo' },
        { key: 'checklist', label: 'Checklist' },
      ]);
      items.push({
        key,
        entityType: 'node',
        label,
        hierarchyPath: `${targetFunnel.name} › ${existingNode.label}`,
        incomingId,
        matchedId: existingNode.id,
        matchedBy: incomingId && existingNode.id === incomingId ? 'id' : 'slug',
        action: diffs.length === 0 ? 'keep' : 'update',
        defaultResolution: diffs.length === 0 ? 'skip' : 'update',
        reason:
          diffs.length === 0
            ? 'Etapa já idêntica.'
            : `${diffs.length} campo(s) da etapa atualizado(s) (métricas e leads preservados).`,
        diffs,
        parentFunnelKey: fMatch?.key,
        incoming: { ...patch, funnelId: targetFunnel.id },
      });
    }
  });

  // --- BRAIN ITEMS ---
  rawBrainItems.forEach((entry, idx) => {
    const it = entry.data;
    const title = asString(it.title) ?? `Nota ${idx + 1}`;
    const incomingId = asString(it.id);
    const key = `brain_item:${idx}`;
    const rawKind = asString(it.kind) as BrainItemKind | undefined;
    const rawStatus = asString(it.status) as BrainItemStatus | undefined;

    const cleanIncoming: Record<string, unknown> = {
      title,
      kind: rawKind && VALID_BRAIN_KINDS.has(rawKind) ? rawKind : 'note',
      summary: asString(it.summary) ?? '',
      status: rawStatus && VALID_BRAIN_STATUS.has(rawStatus) ? rawStatus : 'captura',
      ...(Array.isArray(it.tags) ? { tags: it.tags.filter((x): x is string => typeof x === 'string') } : {}),
      ...(asString(it.companyId) ? { companyId: asString(it.companyId) } : {}),
      ...(asString(it.brandId) ? { brandId: asString(it.brandId) } : {}),
      ...(asString(it.productId) ? { productId: asString(it.productId) } : {}),
      ...(asString(it.funnelId) ? { funnelId: asString(it.funnelId) } : {}),
      ...(asString(it.nodeId) ? { nodeId: asString(it.nodeId) } : {}),
    };

    const byId = incomingId ? brain.items.find((x) => x.id === incomingId) : undefined;
    const bySlug = brain.items.filter((x) => slugify(x.title) === slugify(title));
    let action: SyncPlanItem['action'] = 'create';
    let defaultResolution: SyncPlanItem['defaultResolution'] = 'create';
    let matchedId: string | undefined;
    let matchedBy: SyncPlanItem['matchedBy'] = 'none';
    let diffs: SyncFieldDiff[] = [];
    let reason = 'Nota / decisão nova — será criada no Cérebro.';

    const match = byId ?? (bySlug.length === 1 ? bySlug[0] : undefined);
    if (match) {
      matchedId = match.id;
      matchedBy = byId ? 'id' : 'slug';
      diffs = buildDiffs(match as unknown as Record<string, unknown>, cleanIncoming, [
        { key: 'title', label: 'Título' },
        { key: 'summary', label: 'Resumo' },
        { key: 'status', label: 'Status' },
        { key: 'kind', label: 'Tipo' },
        { key: 'tags', label: 'Tags' },
      ]);
      action = diffs.length === 0 ? 'keep' : 'update';
      defaultResolution = diffs.length === 0 ? 'skip' : 'update';
      reason = diffs.length === 0 ? 'Idêntica à nota já salva.' : `${diffs.length} campo(s) atualizado(s).`;
    }

    items.push({
      key,
      entityType: 'brain_item',
      label: title,
      hierarchyPath: `Cérebro › ${title}`,
      incomingId,
      matchedId,
      matchedBy,
      action,
      defaultResolution,
      reason,
      diffs,
      incoming: cleanIncoming,
    });
  });

  // --- BRAIN TASKS ---
  rawBrainTasks.forEach((entry, idx) => {
    const tk = entry.data;
    const title = asString(tk.title) ?? `Tarefa ${idx + 1}`;
    const incomingId = asString(tk.id);
    const key = `brain_task:${idx}`;
    const rawStatus = asString(tk.status) as BrainTaskStatus | undefined;
    const rawPriority = asString(tk.priority) as BrainTaskPriority | undefined;

    const cleanIncoming: Record<string, unknown> = {
      title,
      description: asString(tk.description) ?? '',
      status: rawStatus && VALID_TASK_STATUS.has(rawStatus) ? rawStatus : 'todo',
      priority: rawPriority && VALID_TASK_PRIORITY.has(rawPriority) ? rawPriority : 'media',
      ...(asString(tk.assigneeName) ? { assigneeName: asString(tk.assigneeName) } : {}),
      ...(asString(tk.dueDate) ? { dueDate: asString(tk.dueDate) } : {}),
      ...(Array.isArray(tk.tags) ? { tags: tk.tags.filter((x): x is string => typeof x === 'string') } : {}),
      ...(asString(tk.companyId) ? { companyId: asString(tk.companyId) } : {}),
      ...(asString(tk.brandId) ? { brandId: asString(tk.brandId) } : {}),
      ...(asString(tk.productId) ? { productId: asString(tk.productId) } : {}),
      ...(asString(tk.funnelId) ? { funnelId: asString(tk.funnelId) } : {}),
      ...(asString(tk.nodeId) ? { nodeId: asString(tk.nodeId) } : {}),
    };

    const byId = incomingId ? brain.tasks.find((x) => x.id === incomingId) : undefined;
    const bySlug = brain.tasks.filter((x) => slugify(x.title) === slugify(title));
    let action: SyncPlanItem['action'] = 'create';
    let defaultResolution: SyncPlanItem['defaultResolution'] = 'create';
    let matchedId: string | undefined;
    let matchedBy: SyncPlanItem['matchedBy'] = 'none';
    let diffs: SyncFieldDiff[] = [];
    let reason = 'Tarefa nova — será criada.';

    const match = byId ?? (bySlug.length === 1 ? bySlug[0] : undefined);
    if (match) {
      matchedId = match.id;
      matchedBy = byId ? 'id' : 'slug';
      diffs = buildDiffs(match as unknown as Record<string, unknown>, cleanIncoming, [
        { key: 'title', label: 'Título' },
        { key: 'description', label: 'Descrição' },
        { key: 'status', label: 'Status' },
        { key: 'priority', label: 'Prioridade' },
        { key: 'assigneeName', label: 'Responsável' },
        { key: 'dueDate', label: 'Prazo' },
      ]);
      action = diffs.length === 0 ? 'keep' : 'update';
      defaultResolution = diffs.length === 0 ? 'skip' : 'update';
      reason = diffs.length === 0 ? 'Idêntica à tarefa já existente.' : `${diffs.length} campo(s) atualizado(s).`;
    }

    items.push({
      key,
      entityType: 'brain_task',
      label: title,
      hierarchyPath: `Tarefas › ${title}`,
      incomingId,
      matchedId,
      matchedBy,
      action,
      defaultResolution,
      reason,
      diffs,
      incoming: cleanIncoming,
    });
  });

  // Assign asset entries to matched funnel keys when possible
  for (const a of assetEntries) {
    if (a.funnelHintSlug) {
      const hit = funnelKeyByIdOrSlug.get(a.funnelHintSlug);
      if (hit) a.funnelKey = hit.key;
    } else if (rawFunnels.length === 1) {
      a.funnelKey = 'funnel:0';
    }
  }

  const summary = {
    create: items.filter((i) => i.action === 'create').length,
    update: items.filter((i) => i.action === 'update').length,
    keep: items.filter((i) => i.action === 'keep').length,
    conflict: items.filter((i) => i.action === 'conflict').length,
    assetsCount: assetEntries.length,
    skippedFiles: skippedFiles.slice(0, 30),
  };

  const detectedFormat: EcosystemSyncPlan['detectedFormat'] = hasWorkspaceJson
    ? 'ecosystem_zip'
    : hasEcosystemEntities
      ? 'partial_zip'
      : hasFolderHints
        ? 'folder_hints'
        : 'funnel_zip';

  const planId = `sync-${crypto.randomBytes(6).toString('hex')}`;
  const now = new Date();
  const plan: EcosystemSyncPlan = {
    planId,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + PLAN_TTL_MS).toISOString(),
    sourceLabel: input.sourceLabel || 'pacote.zip',
    detectedFormat,
    summary,
    items,
  };

  const zipPath = path.join(PLAN_DIR, `${planId}.zip`);
  const metaPath = path.join(PLAN_DIR, `${planId}.json`);
  fs.writeFileSync(zipPath, input.zipBuffer);
  const meta: StagedPlanMeta = { plan, zipPath, assetEntries };
  writeJsonAtomicSync(metaPath, meta, false);

  return plan;
}

async function createSafetySnapshot(label: string): Promise<EcosystemSnapshotSummary> {
  ensureDir(SNAPSHOT_DIR);
  const [store, brain] = await Promise.all([
    exportEcosystemSnapshotData(),
    Promise.resolve(exportBrainItemsAndTasksSnapshot()),
  ]);
  const id = `snap-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const createdAt = new Date().toISOString();
  const file: StoredSnapshotFile = { id, createdAt, label, store, brain };
  writeJsonAtomicSync(path.join(SNAPSHOT_DIR, `${id}.json`), file, false);

  // Keep only the latest MAX_SNAPSHOTS files
  const entries = fs
    .readdirSync(SNAPSHOT_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .reverse();
  for (const old of entries.slice(MAX_SNAPSHOTS)) {
    fs.rmSync(path.join(SNAPSHOT_DIR, old), { force: true });
  }

  return {
    id,
    createdAt,
    label,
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

export function listEcosystemSnapshots(): EcosystemSnapshotSummary[] {
  ensureDir(SNAPSHOT_DIR);
  const files = fs
    .readdirSync(SNAPSHOT_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .reverse();
  const out: EcosystemSnapshotSummary[] = [];
  for (const file of files) {
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(SNAPSHOT_DIR, file), 'utf8')) as StoredSnapshotFile;
      out.push({
        id: parsed.id,
        createdAt: parsed.createdAt,
        label: parsed.label,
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
      // skip corrupt snapshot
    }
  }
  return out;
}

export async function restoreEcosystemSnapshot(snapshotId: string): Promise<boolean> {
  const safeId = path.basename(snapshotId).replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) return false;
  const targetPath = path.join(SNAPSHOT_DIR, `${safeId}.json`);
  if (!fs.existsSync(targetPath)) return false;
  const parsed = JSON.parse(fs.readFileSync(targetPath, 'utf8')) as StoredSnapshotFile;
  await restoreEcosystemSnapshotData(parsed.store);
  restoreBrainItemsAndTasksSnapshot(parsed.brain);
  return true;
}

function normalizeIncomingNodeForCreate(raw: Record<string, unknown>): FunnelNode {
  const incomingId = asString(raw.id);
  const label = asString(raw.label) ?? 'Nova Etapa';
  const rawMetrics = isRecord(raw.metrics) ? raw.metrics : {};
  return {
    ...(raw as unknown as FunnelNode),
    id: incomingId || `node-${crypto.randomBytes(4).toString('hex')}`,
    label,
    type: (asString(raw.type) ?? 'landing_page') as FunnelNode['type'],
    category: (asString(raw.category) ?? 'page') as FunnelNode['category'],
    x: asNumber(raw.x) ?? 120,
    y: asNumber(raw.y) ?? 120,
    metrics: {
      visitors: asNumber(rawMetrics.visitors) ?? 0,
      conversions: asNumber(rawMetrics.conversions) ?? 0,
      conversionRate: asNumber(rawMetrics.conversionRate) ?? 0,
      cost: asNumber(rawMetrics.cost) ?? 0,
      revenue: asNumber(rawMetrics.revenue) ?? 0,
      ...(asNumber(rawMetrics.avgTicket) !== undefined ? { avgTicket: asNumber(rawMetrics.avgTicket) } : {}),
    },
  };
}

function mergeNodesNonDestructive(existingNodes: FunnelNode[], incomingNodes: Record<string, unknown>[]): FunnelNode[] {
  const result: FunnelNode[] = structuredClone(existingNodes);
  for (const raw of incomingNodes) {
    const incomingId = asString(raw.id);
    const label = asString(raw.label) ?? '';
    const idx =
      (incomingId ? result.findIndex((n) => n.id === incomingId) : -1) >= 0
        ? result.findIndex((n) => n.id === incomingId)
        : result.findIndex((n) => slugify(n.label) === slugify(label));

    if (idx >= 0) {
      const patch = sanitizeNodePatchForDiff(raw);
      const current = result[idx];
      result[idx] = {
        ...current,
        ...patch,
        id: current.id,
        // Never lose existing metrics if incoming doesn't provide positive values
        metrics: {
          ...current.metrics,
          ...(isRecord(patch.metrics) ? patch.metrics : {}),
        },
      } as FunnelNode;
    } else {
      result.push(normalizeIncomingNodeForCreate(raw));
    }
  }
  return result;
}

function mergeEdgesNonDestructive(existingEdges: FunnelEdge[], incomingEdges: Record<string, unknown>[]): FunnelEdge[] {
  const result: FunnelEdge[] = structuredClone(existingEdges);
  const existingKeys = new Set(result.map((e) => `${e.source}->${e.target}`));
  for (const raw of incomingEdges) {
    const src = asString(raw.source);
    const tgt = asString(raw.target);
    if (!src || !tgt) continue;
    const edgeKey = `${src}->${tgt}`;
    if (!existingKeys.has(edgeKey)) {
      result.push({
        ...(raw as unknown as FunnelEdge),
        id: asString(raw.id) || `edge-${crypto.randomBytes(4).toString('hex')}`,
        source: src,
        target: tgt,
        conversionRate: asNumber(raw.conversionRate) ?? 0,
      });
      existingKeys.add(edgeKey);
    }
  }
  return result;
}

export async function applyEcosystemSyncPlan(input: {
  planId: string;
  resolutions?: Record<string, EcosystemItemResolution>;
}): Promise<EcosystemApplyResult> {
  cleanupExpiredPlans();
  const safePlanId = path.basename(input.planId).replace(/[^a-zA-Z0-9_-]/g, '');
  const metaPath = path.join(PLAN_DIR, `${safePlanId}.json`);
  if (!fs.existsSync(metaPath)) {
    throw new Error('Prévia expirada ou não encontrada. Envie o ZIP novamente.');
  }

  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as StagedPlanMeta;
  const { plan, zipPath, assetEntries } = meta;

  // ALWAYS create an automatic rollback snapshot before mutating anything!
  const snapshot = await createSafetySnapshot(`Antes de sincronizar "${plan.sourceLabel}"`);

  const resolutions = input.resolutions ?? {};
  const resolvedCompanyIds = new Map<string, string>();
  const resolvedBrandIds = new Map<string, string>();
  const resolvedFunnelIds = new Map<string, string>();

  let created = 0;
  let updated = 0;
  let skipped = 0;
  let kept = 0;
  let assetsImported = 0;
  const errors: string[] = [];

  const getDecision = (item: SyncPlanItem): { action: EcosystemItemResolution['action']; targetId?: string } => {
    const explicit = resolutions[item.key];
    if (explicit) return explicit;
    return { action: item.defaultResolution, targetId: item.matchedId };
  };

  // Apply in strict macro -> micro order
  const orderedTypes: SyncPlanItem['entityType'][] = [
    'company',
    'brand',
    'product',
    'funnel',
    'node',
    'brain_item',
    'brain_task',
  ];

  for (const entityType of orderedTypes) {
    for (const item of plan.items.filter((i) => i.entityType === entityType)) {
      const decision = getDecision(item);
      if (decision.action === 'skip') {
        if (item.action === 'keep') kept += 1;
        else skipped += 1;
        if (item.matchedId) {
          if (entityType === 'company') resolvedCompanyIds.set(item.key, item.matchedId);
          if (entityType === 'brand') resolvedBrandIds.set(item.key, item.matchedId);
          if (entityType === 'funnel') resolvedFunnelIds.set(item.key, item.matchedId);
        }
        continue;
      }

      try {
        if (entityType === 'company') {
          if (decision.action === 'update' && (decision.targetId ?? item.matchedId)) {
            const targetId = (decision.targetId ?? item.matchedId)!;
            await updateCompany(targetId, item.incoming as Partial<CompanyRecord>);
            resolvedCompanyIds.set(item.key, targetId);
            updated += 1;
          } else {
            const comp = await createCompany({
              name: String(item.incoming.name ?? item.label),
              segment: asString(item.incoming.segment),
              cnpj: asString(item.incoming.cnpj),
              website: asString(item.incoming.website),
              color: asString(item.incoming.color),
              ownerRoster: Array.isArray(item.incoming.ownerRoster)
                ? (item.incoming.ownerRoster as string[])
                : undefined,
            });
            resolvedCompanyIds.set(item.key, comp.id);
            created += 1;
          }
        } else if (entityType === 'brand') {
          const targetId = decision.targetId ?? item.matchedId;
          if (decision.action === 'update' && targetId) {
            await updateBrand(targetId, item.incoming as Partial<BrandRecord>);
            resolvedBrandIds.set(item.key, targetId);
            updated += 1;
          } else {
            let companyId =
              (item.parentCompanyKey ? resolvedCompanyIds.get(item.parentCompanyKey) : undefined) ??
              asString(item.incoming.companyId);
            if (!companyId) {
              const cat = await listEnterpriseCatalog();
              companyId = cat.companies[0]?.id;
            }
            if (!companyId) {
              const fallbackComp = await createCompany({ name: 'Empresa Principal' });
              companyId = fallbackComp.id;
            }
            const br = await createBrand({
              companyId,
              name: String(item.incoming.name ?? item.label),
              positioning: asString(item.incoming.positioning),
              toneOfVoice: asString(item.incoming.toneOfVoice),
              website: asString(item.incoming.website),
              ownerRoster: Array.isArray(item.incoming.ownerRoster)
                ? (item.incoming.ownerRoster as string[])
                : undefined,
              playbooks: Array.isArray(item.incoming.playbooks)
                ? (item.incoming.playbooks as BrandRecord['playbooks'])
                : undefined,
            });
            resolvedBrandIds.set(item.key, br.id);
            created += 1;
          }
        } else if (entityType === 'product') {
          const targetId = decision.targetId ?? item.matchedId;
          if (decision.action === 'update' && targetId) {
            await updateProduct(targetId, item.incoming as Partial<ProductRecord>);
            updated += 1;
          } else {
            let brandId =
              (item.parentBrandKey ? resolvedBrandIds.get(item.parentBrandKey) : undefined) ??
              asString(item.incoming.brandId);
            if (!brandId) {
              const cat = await listEnterpriseCatalog();
              brandId = cat.brands[0]?.id;
            }
            if (!brandId) {
              const cat = await listEnterpriseCatalog();
              const compId = cat.companies[0]?.id ?? (await createCompany({ name: 'Empresa Principal' })).id;
              brandId = (await createBrand({ companyId: compId, name: 'Marca Principal' })).id;
            }
            await createProduct({
              brandId,
              name: String(item.incoming.name ?? item.label),
              role: (asString(item.incoming.role) as ValueLadderRole) ?? 'core',
              avgTicket: asNumber(item.incoming.avgTicket) ?? 0,
              unitCost: asNumber(item.incoming.unitCost),
              platform: asString(item.incoming.platform),
              checkoutUrl: asString(item.incoming.checkoutUrl),
              description: asString(item.incoming.description),
              status: (asString(item.incoming.status) as ProductRecord['status']) ?? 'ativo',
            });
            created += 1;
          }
        } else if (entityType === 'funnel') {
          const targetId = decision.targetId ?? item.matchedId;
          const brandId =
            (item.parentBrandKey ? resolvedBrandIds.get(item.parentBrandKey) : undefined) ??
            asString(item.incoming.brandId);
          const incomingNodes = Array.isArray(item.incoming.nodes)
            ? (item.incoming.nodes.filter(isRecord) as Record<string, unknown>[])
            : [];
          const incomingEdges = Array.isArray(item.incoming.edges)
            ? (item.incoming.edges.filter(isRecord) as Record<string, unknown>[])
            : [];

          if (decision.action === 'update' && targetId) {
            const existing = await getFunnel(targetId);
            if (!existing) throw new Error('Funil de destino não encontrado.');
            const merged: Funnel = {
              ...existing,
              name: asString(item.incoming.name) ?? existing.name,
              description: asString(item.incoming.description) ?? existing.description,
              category: (asString(item.incoming.category) as FunnelCategory) ?? existing.category,
              status: (asString(item.incoming.status) as FunnelStatus) ?? existing.status,
              brandId: brandId ?? existing.brandId,
              nodes: mergeNodesNonDestructive(existing.nodes, incomingNodes),
              edges: mergeEdgesNonDestructive(existing.edges, incomingEdges),
              // Live leads and events are strictly preserved
              leads: existing.leads,
              recentEvents: existing.recentEvents,
            };
            await saveFunnel(merged);
            resolvedFunnelIds.set(item.key, existing.id);
            updated += 1;
          } else {
            const createdFunnel = await createFunnel({
              name: String(item.incoming.name ?? item.label),
              description: asString(item.incoming.description),
              category: (asString(item.incoming.category) as FunnelCategory) ?? 'trafego',
              status: (asString(item.incoming.status) as FunnelStatus) ?? 'ativo',
              brandId,
              nodes: incomingNodes.map((n) => normalizeIncomingNodeForCreate(n)),
              edges: incomingEdges.map((e) => ({
                ...(e as unknown as FunnelEdge),
                id: asString(e.id) || `edge-${crypto.randomBytes(4).toString('hex')}`,
                source: asString(e.source) ?? '',
                target: asString(e.target) ?? '',
                conversionRate: asNumber(e.conversionRate) ?? 0,
              })),
              zones: Array.isArray(item.incoming.zones)
                ? (item.incoming.zones as Funnel['zones'])
                : undefined,
            });
            resolvedFunnelIds.set(item.key, createdFunnel.id);
            created += 1;
          }
        } else if (entityType === 'node') {
          const targetFunnelId =
            (item.parentFunnelKey ? resolvedFunnelIds.get(item.parentFunnelKey) : undefined) ??
            decision.targetId ??
            asString(item.incoming.funnelId);
          if (!targetFunnelId) {
            skipped += 1;
            continue;
          }
          const fn = await getFunnel(targetFunnelId);
          if (!fn) {
            skipped += 1;
            continue;
          }
          const isUpdate = decision.action === 'update' && Boolean(item.matchedId);
          const mergedNodes = mergeNodesNonDestructive(fn.nodes, [
            { ...item.incoming, ...(isUpdate ? { id: item.matchedId } : {}) },
          ]);
          await saveFunnel({ ...fn, nodes: mergedNodes, leads: fn.leads, recentEvents: fn.recentEvents });
          if (isUpdate) updated += 1;
          else created += 1;
        } else if (entityType === 'brain_item') {
          const targetId = decision.targetId ?? item.matchedId;
          if (decision.action === 'update' && targetId) {
            updateBrainItem(targetId, {
              title: asString(item.incoming.title),
              summary: asString(item.incoming.summary),
              status: asString(item.incoming.status) as BrainItemStatus | undefined,
              kind: asString(item.incoming.kind) as BrainItemKind | undefined,
              tags: Array.isArray(item.incoming.tags) ? (item.incoming.tags as string[]) : undefined,
            });
            updated += 1;
          } else {
            createBrainItem({
              title: String(item.incoming.title ?? item.label),
              kind: (asString(item.incoming.kind) as BrainItemKind) ?? 'note',
              summary: asString(item.incoming.summary) ?? '',
              status: (asString(item.incoming.status) as BrainItemStatus) ?? 'captura',
              tags: Array.isArray(item.incoming.tags) ? (item.incoming.tags as string[]) : [],
              companyId: asString(item.incoming.companyId),
              brandId: asString(item.incoming.brandId),
              productId: asString(item.incoming.productId),
              funnelId: asString(item.incoming.funnelId),
              nodeId: asString(item.incoming.nodeId),
            });
            created += 1;
          }
        } else if (entityType === 'brain_task') {
          const targetId = decision.targetId ?? item.matchedId;
          if (decision.action === 'update' && targetId) {
            updateBrainTask(targetId, {
              title: asString(item.incoming.title),
              description: asString(item.incoming.description),
              status: asString(item.incoming.status) as BrainTaskStatus | undefined,
              priority: asString(item.incoming.priority) as BrainTaskPriority | undefined,
              assigneeName: asString(item.incoming.assigneeName),
              dueDate: asString(item.incoming.dueDate),
              tags: Array.isArray(item.incoming.tags) ? (item.incoming.tags as string[]) : undefined,
            });
            updated += 1;
          } else {
            createBrainTask({
              title: String(item.incoming.title ?? item.label),
              description: asString(item.incoming.description) ?? '',
              status: (asString(item.incoming.status) as BrainTaskStatus) ?? 'todo',
              priority: (asString(item.incoming.priority) as BrainTaskPriority) ?? 'media',
              assigneeName: asString(item.incoming.assigneeName),
              dueDate: asString(item.incoming.dueDate),
              tags: Array.isArray(item.incoming.tags) ? (item.incoming.tags as string[]) : [],
              companyId: asString(item.incoming.companyId),
              brandId: asString(item.incoming.brandId),
              productId: asString(item.incoming.productId),
              funnelId: asString(item.incoming.funnelId),
              nodeId: asString(item.incoming.nodeId),
            });
            created += 1;
          }
        }
      } catch (err) {
        errors.push(`${item.label}: ${err instanceof Error ? err.message : 'erro ao aplicar'}`);
      }
    }
  }

  // Attach non-JSON assets to resolved funnels cleanly
  if (assetEntries.length > 0 && fs.existsSync(zipPath)) {
    try {
      const zipBuf = fs.readFileSync(zipPath);
      const zip = await JSZip.loadAsync(zipBuf);
      const zipMap = new Map<string, JSZip.JSZipObject>();
      const rawPaths: string[] = [];
      for (const obj of Object.values(zip.files)) {
        if (obj.dir) continue;
        const safe = sanitizeRelativePackagePath(obj.name);
        if (safe) rawPaths.push(safe);
      }
      const prefix = stripCommonRoot(rawPaths);
      for (const obj of Object.values(zip.files)) {
        if (obj.dir) continue;
        const safe = sanitizeRelativePackagePath(obj.name);
        if (!safe) continue;
        const rel = prefix && safe.startsWith(prefix) ? safe.slice(prefix.length) : safe;
        zipMap.set(rel, obj);
      }

      const fallbackFunnelId = [...resolvedFunnelIds.values()][0];
      for (const asset of assetEntries) {
        const targetFunnelId = (asset.funnelKey ? resolvedFunnelIds.get(asset.funnelKey) : undefined) ?? fallbackFunnelId;
        if (!targetFunnelId) continue;
        const entry = zipMap.get(asset.relativePath);
        if (!entry) continue;
        try {
          const buf = await entry.async('nodebuffer');
          if (buf.length === 0 || buf.length > MAX_SINGLE_ASSET_BYTES) continue;
          const fn = await getFunnel(targetFunnelId);
          const inferred = fn ? inferNodeIdForAssetPath(asset.relativePath, fn) : undefined;
          const saved = saveFunnelAsset({
            funnelId: targetFunnelId,
            nodeId: inferred?.nodeId,
            relativePath: asset.relativePath,
            originalName: path.basename(asset.relativePath),
            buffer: buf,
            setAsCover: inferred?.isPreferredCover,
          });
          if (saved.isCover && inferred?.nodeId && fn) {
            const targetNode = fn.nodes.find((n) => n.id === inferred.nodeId);
            if (targetNode && targetNode.coverAssetId !== saved.id) {
              targetNode.coverAssetId = saved.id;
              await saveFunnel(fn);
            }
          }
          assetsImported += 1;
        } catch {
          errors.push(`Arquivo não importado: ${asset.relativePath}`);
        }
      }
    } catch {
      errors.push('Não foi possível ler os arquivos anexos do ZIP.');
    }
  }

  // Cleanup staged temp files
  fs.rmSync(metaPath, { force: true });
  if (fs.existsSync(zipPath)) fs.rmSync(zipPath, { force: true });

  return {
    snapshotId: snapshot.id,
    created,
    updated,
    skipped,
    kept,
    assetsImported,
    errors,
  };
}

export async function exportEcosystemZip(): Promise<{ buffer: Buffer; filename: string }> {
  const [store, brain] = await Promise.all([
    exportEcosystemSnapshotData(),
    Promise.resolve(exportBrainItemsAndTasksSnapshot()),
  ]);

  const zip = new JSZip();
  const dateTag = new Date().toISOString().slice(0, 10);

  zip.file(
    'README.md',
    [
      '# Ecossistema VektorFunnel (Backup & Sincronização Inteligente)',
      '',
      `Exportado em: ${new Date().toLocaleString('pt-BR')}`,
      '',
      '## Como usar com segurança',
      '1. Edite `workspace.json` (empresas, marcas, produtos), `funnels/*.json`, ou `brain/*.json`.',
      '2. Você pode subir o ZIP inteiro **ou apenas a parte que quiser alterar** (parcial).',
      '3. Ao subir em **Pacote ZIP → Sincronizar Ecossistema**, o sistema abre o **Modo Raio-X** primeiro.',
      '4. Nada é gravado sem sua confirmação e **nada é apagado automaticamente**.',
      '5. Leads, histórico de eventos e chaves de API não são incluídos neste backup.',
      '',
    ].join('\n'),
  );

  zip.file(
    'workspace.json',
    JSON.stringify(
      {
        version: 'vektor-ecosystem-1',
        exportedAt: new Date().toISOString(),
        companies: store.companies,
        brands: store.brands,
        products: store.products,
      },
      null,
      2,
    ),
  );

  for (const fn of store.funnels) {
    const slug = slugify(fn.name) || fn.id;
    const shortId = fn.id.slice(-6);
    zip.file(`funnels/${slug}--${shortId}.json`, JSON.stringify(fn, null, 2));

    // Include real uploaded assets (safe relative path)
    const assets = listFunnelAssets(fn.id);
    for (const a of assets) {
      const resolved = getFunnelAssetWithPath(fn.id, a.id);
      if (!resolved || !fs.existsSync(resolved.filePath)) continue;
      const safeName = sanitizeRelativePackagePath(a.relativePath || a.originalName) || a.originalName;
      zip.file(`assets/${slug}/${safeName}`, fs.readFileSync(resolved.filePath));
    }
  }

  zip.file('brain/items.json', JSON.stringify(brain.items, null, 2));
  zip.file('brain/tasks.json', JSON.stringify(brain.tasks, null, 2));

  const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  return { buffer, filename: `ecossistema-vektor-${dateTag}.zip` };
}
