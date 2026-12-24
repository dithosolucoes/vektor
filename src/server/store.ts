import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { autoLayoutFunnel, autoLayoutWithZones } from '../shared/autoLayout.ts';
import { sanitizeNodeSpec } from '../shared/extendedNodeSpecs.ts';
import {
  computeFunnelKPIs,
  recalculateMetricsFromRecords,
  simulateFunnelFlow,
} from '../shared/funnelMath.ts';
import {
  buildLayeredJsonBundle,
  computeChildFunnelRollup,
  mergeEdgesUnique,
  mergeNodesSafe,
  wouldCreateCycle,
  type IncrementalFeedMode,
  type LayeredJsonBundle,
} from '../shared/fractalFunnel.ts';
import { buildSeedFunnels } from '../shared/templates.ts';
import {
  NODE_CATALOG,
  type AlertEventType,
  type ApiKeyRecord,
  type AuditLogEntry,
  type BrandPlaybookRecord,
  type BrandRecord,
  type CompanyRecord,
  type EdgeKind,
  type EdgePort,
  type Funnel,
  type FunnelCategory,
  type FunnelDocumentRecord,
  type FunnelEdge,
  type FunnelEventRecord,
  type FunnelInterfacePort,
  type FunnelMode,
  type FunnelMetricSyncMode,
  type FunnelNode,
  type FunnelOwnerEntityType,
  type FunnelStatus,
  type FunnelVariation,
  type FunnelVersionRecord,
  type FunnelZone,
  type LeadClassification,
  type LeadMessageEntry,
  type LeadRecord,
  type LeadStageStatus,
  type LegalBasisType,
  type NodeCategory,
  type NodeOpsRules,
  type NodeSubflow,
  type NodeTypeId,
  type OutboundWebhookRule,
  type ProductRecord,
  type SubfunnelRelationMode,
  type SuppressionEntry,
  type ValueLadderRole,
  type WebhookDeliveryLog,
} from '../shared/types.ts';

import { mapPrismaFunnelToDomain, saveFunnelWithPrisma } from './storePrismaMappers.ts';
import {
  createInitialStoreData as createInitialData,
  hashStoreKey as hashKey,
} from './storeSeed.ts';
import type { StoredApiKey, StoreData } from './storeTypes.ts';

import {
  getPrisma,
  readFileStore,
  resetStoreCacheForTests,
  writeFileStore,
} from './storeRuntime.ts';
import {
  appendAuditLog,
  appendWebhookLogEntry,
  isContactSuppressed,
} from './storeControlTower.ts';
import { listEnterpriseCatalog } from './storeEnterprise.ts';

export { resetStoreCacheForTests };
export * from './storeEnterprise.ts';
export * from './storeControlTower.ts';
export * from './storeFractal.ts';


export async function listFunnels(): Promise<Funnel[]> {
  const prisma = getPrisma();
  if (prisma) {
    const rows = await prisma.funnel.findMany({
      include: {
        nodes: true,
        edges: true,
        leads: {
          include: { messages: { orderBy: { createdAt: 'asc' } } },
          orderBy: { updatedAt: 'desc' },
        },
        variations: { orderBy: { createdAt: 'desc' } },
        events: { orderBy: { createdAt: 'desc' }, take: 500 },
      },
      orderBy: { updatedAt: 'desc' },
    });

    if (rows.length === 0) {
      const seed = createInitialData();
      for (const f of seed.funnels) {
        await saveFunnelWithPrisma(prisma, f);
      }
      return seed.funnels;
    }

    return rows.map((r) => {
      const mapped = mapPrismaFunnelToDomain(r);
      return {
        ...mapped,
        nodes: mapped.nodes.map((n) => ({
          ...n,
          id: n.id.startsWith(`${r.id}::`) ? n.id.slice(`${r.id}::`.length) : n.id,
        })),
        edges: mapped.edges.map((e) => ({
          ...e,
          id: e.id.startsWith(`${r.id}::`) ? e.id.slice(`${r.id}::`.length) : e.id,
        })),
      };
    });
  }

  return [...readFileStore().funnels].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
}

export async function getFunnel(id: string): Promise<Funnel | null> {
  const prisma = getPrisma();
  if (prisma) {
    const r = await prisma.funnel.findUnique({
      where: { id },
      include: {
        nodes: true,
        edges: true,
        leads: {
          include: { messages: { orderBy: { createdAt: 'asc' } } },
          orderBy: { updatedAt: 'desc' },
        },
        variations: { orderBy: { createdAt: 'desc' } },
        events: { orderBy: { createdAt: 'desc' }, take: 500 },
      },
    });
    if (!r) return null;
    const mapped = mapPrismaFunnelToDomain(r);
    return {
      ...mapped,
      nodes: mapped.nodes.map((n) => ({
        ...n,
        id: n.id.startsWith(`${r.id}::`) ? n.id.slice(`${r.id}::`.length) : n.id,
      })),
      edges: mapped.edges.map((e) => ({
        ...e,
        id: e.id.startsWith(`${r.id}::`) ? e.id.slice(`${r.id}::`.length) : e.id,
      })),
    };
  }
  return readFileStore().funnels.find((f) => f.id === id) ?? null;
}

async function applyAutoRollupToAncestors(
  savedChild: Funnel,
  visited: Set<string>,
): Promise<void> {
  if (visited.has(savedChild.id)) return;
  visited.add(savedChild.id);

  const all = await listFunnels();
  const rollup = computeChildFunnelRollup(savedChild);
  const now = new Date().toISOString();
  const prisma = getPrisma();

  for (const parent of all) {
    if (parent.id === savedChild.id || visited.has(parent.id)) continue;
    let changed = false;
    const nextNodes = parent.nodes.map((n) => {
      if (n.childFunnelId !== savedChild.id) return n;
      const autoEnabled =
        n.childFunnelSyncMode === 'rollup' || savedChild.metricSyncMode === 'rollup';
      if (!autoEnabled) return n;
      const nextMetrics = {
        ...n.metrics,
        visitors: rollup.visitors > 0 ? rollup.visitors : n.metrics.visitors,
        conversions: rollup.conversions > 0 ? rollup.conversions : n.metrics.conversions,
        conversionRate: rollup.conversionRate > 0 ? rollup.conversionRate : n.metrics.conversionRate,
        cost: rollup.cost > 0 ? rollup.cost : n.metrics.cost,
        revenue: rollup.revenue > 0 ? rollup.revenue : n.metrics.revenue,
        avgTicket: rollup.avgTicket > 0 ? rollup.avgTicket : n.metrics.avgTicket,
      };
      if (
        nextMetrics.visitors !== n.metrics.visitors ||
        nextMetrics.conversions !== n.metrics.conversions ||
        nextMetrics.conversionRate !== n.metrics.conversionRate ||
        nextMetrics.cost !== n.metrics.cost ||
        nextMetrics.revenue !== n.metrics.revenue
      ) {
        changed = true;
        return { ...n, metrics: nextMetrics };
      }
      return n;
    });

    if (changed) {
      const updatedParent: Funnel = { ...parent, nodes: nextNodes, updatedAt: now };
      if (prisma) {
        await saveFunnelWithPrisma(prisma, updatedParent);
      } else {
        const store = readFileStore();
        const idx = store.funnels.findIndex((f) => f.id === updatedParent.id);
        if (idx >= 0) {
          store.funnels[idx] = updatedParent;
          writeFileStore(store);
        }
      }
      await applyAutoRollupToAncestors(updatedParent, visited);
    }
  }
}

export async function saveFunnel(funnel: Funnel): Promise<Funnel> {
  const updated: Funnel = {
    ...funnel,
    leads: funnel.leads ?? [],
    updatedAt: new Date().toISOString(),
  };
  const prisma = getPrisma();
  if (prisma) {
    await saveFunnelWithPrisma(prisma, updated);
    await applyAutoRollupToAncestors(updated, new Set());
    return updated;
  }
  const store = readFileStore();
  const idx = store.funnels.findIndex((f) => f.id === updated.id);
  if (idx >= 0) {
    store.funnels[idx] = updated;
  } else {
    store.funnels.unshift(updated);
  }
  writeFileStore(store);
  await applyAutoRollupToAncestors(updated, new Set());
  return updated;
}

export async function createFunnel(input: {
  name: string;
  description?: string;
  category?: FunnelCategory;
  status?: FunnelStatus;
  mode?: FunnelMode;
  companyId?: string;
  brandId?: string;
  zones?: Funnel['zones'];
  nodes?: FunnelNode[];
  edges?: FunnelEdge[];
  leads?: LeadRecord[];
}): Promise<Funnel> {
  const now = new Date().toISOString();
  const rawNodes = input.nodes ?? [];
  const rawEdges = input.edges ?? [];
  const layoutedNodes = autoLayoutFunnel(rawNodes, rawEdges);

  let resolvedCompanyId = input.companyId;
  let inheritedRoster: string[] | undefined;
  if (input.brandId) {
    const catalog = await listEnterpriseCatalog();
    const brand = catalog.brands.find((b) => b.id === input.brandId);
    if (brand) {
      resolvedCompanyId = resolvedCompanyId || brand.companyId;
      if (brand.ownerRoster && brand.ownerRoster.length > 0) {
        inheritedRoster = [...brand.ownerRoster];
      } else {
        const comp = catalog.companies.find((c) => c.id === brand.companyId);
        if (comp?.ownerRoster && comp.ownerRoster.length > 0) {
          inheritedRoster = [...comp.ownerRoster];
        }
      }
    }
  } else if (resolvedCompanyId) {
    const catalog = await listEnterpriseCatalog();
    const comp = catalog.companies.find((c) => c.id === resolvedCompanyId);
    if (comp?.ownerRoster && comp.ownerRoster.length > 0) {
      inheritedRoster = [...comp.ownerRoster];
    }
  }

  const funnel: Funnel = {
    id: `fnl-${crypto.randomBytes(4).toString('hex')}`,
    name: input.name.trim() || 'Novo Funil Digital',
    description: input.description ?? '',
    category: input.category ?? 'trafego',
    status: input.status ?? 'ativo',
    mode: input.mode ?? 'simulate',
    currency: 'BRL',
    companyId: resolvedCompanyId,
    brandId: input.brandId,
    ownerRoster: inheritedRoster,
    zones: input.zones,
    nodes: layoutedNodes,
    edges: rawEdges,
    leads: input.leads ?? [],
    variations: [],
    recentEvents: [],
    createdAt: now,
    updatedAt: now,
  };
  return saveFunnel(funnel);
}

export async function deleteFunnel(id: string): Promise<boolean> {
  const prisma = getPrisma();
  if (prisma) {
    const res = await prisma.funnel.deleteMany({ where: { id } });
    return res.count > 0;
  }
  const store = readFileStore();
  const prevLen = store.funnels.length;
  store.funnels = store.funnels.filter((f) => f.id !== id);
  if (store.funnels.length !== prevLen) {
    writeFileStore(store);
    return true;
  }
  return false;
}

export async function duplicateFunnel(id: string): Promise<Funnel | null> {
  const existing = await getFunnel(id);
  if (!existing) return null;
  const now = new Date().toISOString();
  const copy: Funnel = {
    ...JSON.parse(JSON.stringify(existing)),
    id: `fnl-${crypto.randomBytes(4).toString('hex')}`,
    name: `${existing.name} (Cópia)`,
    status: 'rascunho',
    createdAt: now,
    updatedAt: now,
  };
  return saveFunnel(copy);
}

export async function importFunnelFromJson(raw: unknown): Promise<Funnel> {
  if (!raw || typeof raw !== 'object') {
    throw new Error('JSON inválido: esperado um objeto com name, nodes e edges.');
  }

  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'Funil Importado via JSON';
  const description = typeof obj.description === 'string' ? obj.description : '';
  const validCategories: FunnelCategory[] = ['trafego', 'disparo', 'lancamento', 'perpetuo', 'high_ticket', 'ecommerce'];
  const category: FunnelCategory = validCategories.includes(obj.category as FunnelCategory)
    ? (obj.category as FunnelCategory)
    : 'trafego';
  const mode: FunnelMode = obj.mode === 'simulate' ? 'simulate' : 'live';
  const status: FunnelStatus = obj.status === 'pausado' || obj.status === 'rascunho' ? obj.status : 'ativo';

  const rawNodes = Array.isArray(obj.nodes) ? obj.nodes : [];
  const rawEdges = Array.isArray(obj.edges) ? obj.edges : [];

  if (rawNodes.length === 0) {
    throw new Error('O JSON precisa conter ao menos 1 nó em "nodes".');
  }

  const catalogMap = new Map(NODE_CATALOG.map((c) => [c.type, c]));

  const normalizedNodes: FunnelNode[] = rawNodes.map((item, idx) => {
    const n = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const rawType = typeof n.type === 'string' ? (n.type as NodeTypeId) : 'landing';
    const catalogItem = catalogMap.get(rawType);
    const resolvedType: NodeTypeId = catalogItem ? rawType : 'landing';

    const validCats: NodeCategory[] = ['traffic', 'page', 'action', 'sales'];
    const resolvedCategory: NodeCategory = validCats.includes(n.category as NodeCategory)
      ? (n.category as NodeCategory)
      : catalogItem?.category ?? 'page';

    const m = (n.metrics && typeof n.metrics === 'object' ? n.metrics : {}) as Record<string, unknown>;
    const visitors = Number(n.visitors ?? m.visitors ?? 0) || 0;
    const conversionRate = Number(n.conversionRate ?? m.conversionRate ?? catalogItem?.defaultConversionRate ?? 20) || 0;
    const conversions = Number(n.conversions ?? m.conversions ?? Math.round((visitors * conversionRate) / 100)) || 0;
    const cost = Number(n.cost ?? m.cost ?? 0) || 0;
    const avgTicket = n.avgTicket !== undefined || m.avgTicket !== undefined ? Number(n.avgTicket ?? m.avgTicket) : undefined;
    const revenue =
      Number(n.revenue ?? m.revenue ?? (avgTicket && visitors ? visitors * avgTicket : 0)) || 0;

    const rawWa = (n.whatsappConfig && typeof n.whatsappConfig === 'object' ? n.whatsappConfig : null) as
      | (FunnelNode['whatsappConfig'] & Record<string, unknown>)
      | null;

    const wa: FunnelNode['whatsappConfig'] | undefined = rawWa
      ? {
          exactMessage: String(rawWa.exactMessage ?? ''),
          customerCondition: String(rawWa.customerCondition ?? ''),
          owner: String(rawWa.owner ?? 'Equipe Comercial'),
          window24hActive: rawWa.window24hActive !== false,
          followUpDeadlineHours: Number(rawWa.followUpDeadlineHours ?? 2) || 0,
          nextStep: String(rawWa.nextStep ?? ''),
        }
      : undefined;

    const rawOps =
      n.opsRules && typeof n.opsRules === 'object'
        ? (n.opsRules as NodeOpsRules)
        : undefined;
    const extractedOps: NodeOpsRules | undefined =
      rawOps ||
      (rawWa && (rawWa.criteria || rawWa.qaGate || rawWa.thinker || rawWa.example || rawWa.phase))
        ? {
            phase:
              rawOps?.phase ??
              (typeof rawWa?.phase === 'string' ? rawWa.phase : undefined),
            criteria:
              rawOps?.criteria ??
              (typeof rawWa?.criteria === 'string' ? rawWa.criteria : undefined),
            qaGate:
              rawOps?.qaGate ??
              (typeof rawWa?.qaGate === 'string' ? rawWa.qaGate : undefined),
            thinker:
              rawOps?.thinker ??
              (typeof rawWa?.thinker === 'string' ? rawWa.thinker : undefined),
            example:
              rawOps?.example ??
              (typeof rawWa?.example === 'string' ? rawWa.example : undefined),
            checklist: Array.isArray(rawOps?.checklist) ? rawOps.checklist : undefined,
          }
        : undefined;

    return {
      id: typeof n.id === 'string' && n.id.trim() ? n.id.trim() : `node-${idx + 1}`,
      type: resolvedType,
      category: resolvedCategory,
      label: typeof n.label === 'string' && n.label.trim() ? n.label.trim() : catalogItem?.label ?? `Etapa ${idx + 1}`,
      subtitle: typeof n.subtitle === 'string' ? n.subtitle : undefined,
      url: typeof n.url === 'string' ? n.url : undefined,
      x: typeof n.x === 'number' ? n.x : 0,
      y: typeof n.y === 'number' ? n.y : 0,
      externalSource: typeof n.externalSource === 'string' ? n.externalSource : 'json_import',
      whatsappConfig: wa,
      trafficConfig:
        n.trafficConfig && typeof n.trafficConfig === 'object'
          ? (n.trafficConfig as FunnelNode['trafficConfig'])
          : undefined,
      themeConfig:
        n.themeConfig && typeof n.themeConfig === 'object'
          ? (n.themeConfig as FunnelNode['themeConfig'])
          : undefined,
      automationConfig:
        n.automationConfig && typeof n.automationConfig === 'object'
          ? (n.automationConfig as FunnelNode['automationConfig'])
          : undefined,
      nodeSpec: sanitizeNodeSpec(n.nodeSpec),
      opsRules: extractedOps,
      subflow:
        n.subflow && typeof n.subflow === 'object'
          ? (n.subflow as NodeSubflow)
          : undefined,
      childFunnelId:
        typeof n.childFunnelId === 'string' && n.childFunnelId.trim()
          ? n.childFunnelId.trim()
          : undefined,
      childFunnelRelation:
        n.childFunnelRelation === 'owned' || n.childFunnelRelation === 'linked'
          ? n.childFunnelRelation
          : undefined,
      childFunnelSyncMode:
        n.childFunnelSyncMode === 'manual' || n.childFunnelSyncMode === 'rollup'
          ? n.childFunnelSyncMode
          : undefined,
      productId: typeof n.productId === 'string' && n.productId.trim() ? n.productId.trim() : undefined,
      coverAssetId: typeof n.coverAssetId === 'string' && n.coverAssetId.trim() ? n.coverAssetId.trim() : undefined,
      media: typeof n.media === 'string' && n.media.trim() ? n.media.trim() : undefined,
      dossier:
        n.dossier && typeof n.dossier === 'object'
          ? {
              pageUrl: typeof (n.dossier as Record<string, unknown>).pageUrl === 'string'
                ? String((n.dossier as Record<string, unknown>).pageUrl)
                : undefined,
              creatives: Array.isArray((n.dossier as Record<string, unknown>).creatives)
                ? ((n.dossier as Record<string, unknown>).creatives as FunnelNode['dossier'] extends undefined ? never : NonNullable<FunnelNode['dossier']>['creatives'])
                : [],
              scripts: Array.isArray((n.dossier as Record<string, unknown>).scripts)
                ? ((n.dossier as Record<string, unknown>).scripts as FunnelNode['dossier'] extends undefined ? never : NonNullable<FunnelNode['dossier']>['scripts'])
                : [],
              testHistory: Array.isArray((n.dossier as Record<string, unknown>).testHistory)
                ? ((n.dossier as Record<string, unknown>).testHistory as FunnelNode['dossier'] extends undefined ? never : NonNullable<FunnelNode['dossier']>['testHistory'])
                : [],
              notes: typeof (n.dossier as Record<string, unknown>).notes === 'string'
                ? String((n.dossier as Record<string, unknown>).notes)
                : undefined,
              updatedAt: typeof (n.dossier as Record<string, unknown>).updatedAt === 'string'
                ? String((n.dossier as Record<string, unknown>).updatedAt)
                : new Date().toISOString(),
            }
          : undefined,
      metrics: {
        visitors,
        conversions,
        conversionRate,
        cost,
        revenue,
        avgTicket,
        openRate: m.openRate !== undefined ? Number(m.openRate) : undefined,
        clickRate: m.clickRate !== undefined ? Number(m.clickRate) : undefined,
        deliveryRate: m.deliveryRate !== undefined ? Number(m.deliveryRate) : undefined,
        bounceRate: m.bounceRate !== undefined ? Number(m.bounceRate) : undefined,
        optOutRate: m.optOutRate !== undefined ? Number(m.optOutRate) : undefined,
      },
    };
  });

  const nodeIdSet = new Set(normalizedNodes.map((n) => n.id));
  const nodeById = new Map(normalizedNodes.map((n) => [n.id, n]));

  const validEdgeKinds: EdgeKind[] = ['default', 'positive', 'negative', 'recovery'];
  const validPorts: EdgePort[] = ['top', 'right', 'bottom', 'left'];
  const normalizedEdges: FunnelEdge[] = rawEdges
    .map<FunnelEdge | null>((item, idx) => {
      const e = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const source = String(e.source ?? e.from ?? '').trim();
      const target = String(e.target ?? e.to ?? '').trim();
      if (!nodeIdSet.has(source) || !nodeIdSet.has(target)) return null;

      const srcNode = nodeById.get(source)!;
      const dstNode = nodeById.get(target)!;
      const computedRate =
        e.conversionRate !== undefined
          ? Number(e.conversionRate)
          : srcNode.metrics.visitors > 0 && dstNode.metrics.visitors > 0
            ? Number(Math.min(100, (dstNode.metrics.visitors / srcNode.metrics.visitors) * 100).toFixed(1))
            : srcNode.metrics.conversionRate || 25;

      const volume =
        e.volume !== undefined
          ? Number(e.volume)
          : dstNode.metrics.visitors > 0
            ? dstNode.metrics.visitors
            : Math.round((srcNode.metrics.visitors * computedRate) / 100);

      const edgeObj: FunnelEdge = {
        id: typeof e.id === 'string' && e.id.trim() ? e.id.trim() : `edge-${idx + 1}`,
        source,
        target,
        conversionRate: Number.isFinite(computedRate) ? computedRate : 0,
        volume: Number.isFinite(volume) ? volume : 0,
      };
      if (typeof e.label === 'string') {
        edgeObj.label = e.label;
      }
      if (typeof e.edgeKind === 'string' && validEdgeKinds.includes(e.edgeKind as EdgeKind)) {
        edgeObj.edgeKind = e.edgeKind as EdgeKind;
      }
      if (typeof e.sourcePort === 'string' && validPorts.includes(e.sourcePort as EdgePort)) {
        edgeObj.sourcePort = e.sourcePort as EdgePort;
      }
      if (typeof e.targetPort === 'string' && validPorts.includes(e.targetPort as EdgePort)) {
        edgeObj.targetPort = e.targetPort as EdgePort;
      }
      return edgeObj;
    })
    .filter((e): e is FunnelEdge => e !== null);

  const explicitZones = Array.isArray(obj.zones) ? (obj.zones as Funnel['zones']) : undefined;
  const hasAllCoords = normalizedNodes.every(
    (n) => typeof n.x === 'number' && typeof n.y === 'number' && !(n.x === 0 && n.y === 0),
  );
  const autoLayoutResult = hasAllCoords
    ? {
        nodes: normalizedNodes,
        zones: explicitZones ?? autoLayoutWithZones(normalizedNodes, normalizedEdges, [], false).zones,
      }
    : autoLayoutWithZones(normalizedNodes, normalizedEdges, explicitZones ?? [], true);

  const simulated =
    mode === 'simulate'
      ? simulateFunnelFlow(autoLayoutResult.nodes, normalizedEdges)
      : { nodes: autoLayoutResult.nodes, edges: normalizedEdges };

  const now = new Date().toISOString();
  const targetId = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `fnl-${crypto.randomBytes(4).toString('hex')}`;
  const existing = await getFunnel(targetId);

  const initialZones =
    autoLayoutResult.zones && autoLayoutResult.zones.length > 0
      ? autoLayoutResult.zones
      : existing?.zones;

  const prevVersions = existing?.versions ?? [];
  const nextVersionNumber =
    prevVersions.length > 0 ? Math.max(...prevVersions.map((v) => v.versionNumber)) + 1 : 1;
  const importVersion: FunnelVersionRecord = {
    id: `ver-${crypto.randomBytes(4).toString('hex')}`,
    versionNumber: nextVersionNumber,
    label: nextVersionNumber === 1 ? 'v1 · Original Importado' : `v${nextVersionNumber} · Reimportado JSON`,
    source: 'import_json',
    summary: `${simulated.nodes.length} cards · ${simulated.edges.length} setas · ${(initialZones ?? []).length} fases`,
    nodes: JSON.parse(JSON.stringify(simulated.nodes)),
    edges: JSON.parse(JSON.stringify(simulated.edges)),
    zones: initialZones ? JSON.parse(JSON.stringify(initialZones)) : undefined,
    mode,
    createdAt: now,
  };

  const importedBrandId =
    typeof obj.brandId === 'string' && obj.brandId.trim() ? obj.brandId.trim() : existing?.brandId;
  let importedCompanyId =
    typeof obj.companyId === 'string' && obj.companyId.trim() ? obj.companyId.trim() : existing?.companyId;
  let importedOwnerRoster = existing?.ownerRoster;

  if (importedBrandId) {
    const catalog = await listEnterpriseCatalog();
    const brand = catalog.brands.find((b) => b.id === importedBrandId);
    if (brand) {
      importedCompanyId = importedCompanyId || brand.companyId;
      if (!importedOwnerRoster && brand.ownerRoster && brand.ownerRoster.length > 0) {
        importedOwnerRoster = [...brand.ownerRoster];
      }
    }
  }

  const existingNodeById = new Map((existing?.nodes ?? []).map((n) => [n.id, n]));
  const mergedNodes = simulated.nodes.map((node) => {
    const prev = existingNodeById.get(node.id);
    if (!prev) return node;
    return {
      ...node,
      childFunnelId: node.childFunnelId ?? prev.childFunnelId,
      childFunnelRelation: node.childFunnelRelation ?? prev.childFunnelRelation,
      childFunnelSyncMode: node.childFunnelSyncMode ?? prev.childFunnelSyncMode,
    };
  });

  const validCurrency: Funnel['currency'] =
    obj.currency === 'USD' || obj.currency === 'BRL'
      ? obj.currency
      : existing?.currency ?? 'BRL';

  const funnel: Funnel = {
    id: targetId,
    name,
    description,
    category,
    status,
    mode,
    currency: validCurrency,
    companyId: importedCompanyId,
    brandId: importedBrandId,
    ownerRoster: importedOwnerRoster,
    parentFunnelId: typeof obj.parentFunnelId === 'string' ? obj.parentFunnelId : existing?.parentFunnelId,
    ownerEntityType: (obj.ownerEntityType as Funnel['ownerEntityType']) ?? existing?.ownerEntityType,
    ownerEntityId: typeof obj.ownerEntityId === 'string' ? obj.ownerEntityId : existing?.ownerEntityId,
    ownerEntityLabel: typeof obj.ownerEntityLabel === 'string' ? obj.ownerEntityLabel : existing?.ownerEntityLabel,
    isSubfunnel:
      typeof obj.isSubfunnel === 'boolean'
        ? obj.isSubfunnel
        : Boolean(
            (typeof obj.parentFunnelId === 'string' && obj.parentFunnelId.trim()) ||
              existing?.parentFunnelId ||
              existing?.isSubfunnel,
          ),
    subfunnelLinks:
      obj.subfunnelLinks && typeof obj.subfunnelLinks === 'object'
        ? { ...(existing?.subfunnelLinks ?? {}), ...(obj.subfunnelLinks as Record<string, string>) }
        : existing?.subfunnelLinks,
    interfacePorts: Array.isArray(obj.interfacePorts)
      ? (obj.interfacePorts as Funnel['interfacePorts'])
      : existing?.interfacePorts,
    zones: initialZones,
    nodes: mergedNodes,
    edges: simulated.edges,
    leads: existing?.leads ?? [],
    variations: existing?.variations ?? [],
    documents: Array.isArray(obj.documents)
      ? (obj.documents as FunnelDocumentRecord[])
      : existing?.documents,
    versions: [...prevVersions, importVersion].slice(-25),
    activeVersionId: importVersion.id,
    recentEvents: existing?.recentEvents ?? [],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  return saveFunnel(funnel);
}

export function appendVersionSnapshotToFunnel(
  funnel: Funnel,
  meta: {
    label?: string;
    source: FunnelVersionRecord['source'];
    summary: string;
    reasons?: string[];
  },
): Funnel {
  const existingVersions = [...(funnel.versions ?? [])];
  if (existingVersions.length === 0) {
    existingVersions.push({
      id: `ver-${crypto.randomBytes(4).toString('hex')}`,
      versionNumber: 1,
      label: 'v1 · Versão Base',
      source: 'import_json',
      summary: `${funnel.nodes.length} cards · ${funnel.edges.length} setas`,
      nodes: JSON.parse(JSON.stringify(funnel.nodes)),
      edges: JSON.parse(JSON.stringify(funnel.edges)),
      zones: funnel.zones ? JSON.parse(JSON.stringify(funnel.zones)) : undefined,
      mode: funnel.mode,
      createdAt: funnel.createdAt,
    });
  }

  const nextNumber = Math.max(...existingVersions.map((v) => v.versionNumber)) + 1;
  const newVersion: FunnelVersionRecord = {
    id: `ver-${crypto.randomBytes(4).toString('hex')}`,
    versionNumber: nextNumber,
    label: meta.label?.trim() || `v${nextNumber}`,
    source: meta.source,
    summary: meta.summary,
    reasons: meta.reasons,
    nodes: JSON.parse(JSON.stringify(funnel.nodes)),
    edges: JSON.parse(JSON.stringify(funnel.edges)),
    zones: funnel.zones ? JSON.parse(JSON.stringify(funnel.zones)) : undefined,
    mode: funnel.mode,
    createdAt: new Date().toISOString(),
  };

  return {
    ...funnel,
    versions: [...existingVersions, newVersion].slice(-25),
    activeVersionId: newVersion.id,
    updatedAt: new Date().toISOString(),
  };
}

export async function recordFunnelVersionSnapshot(
  funnelId: string,
  meta: {
    label?: string;
    source: FunnelVersionRecord['source'];
    summary: string;
    reasons?: string[];
    overrideFunnel?: Funnel;
  },
): Promise<Funnel | null> {
  const base = meta.overrideFunnel ?? (await getFunnel(funnelId));
  if (!base) return null;
  const withVersion = appendVersionSnapshotToFunnel(base, meta);
  return saveFunnel(withVersion);
}

export async function activateFunnelVersion(
  funnelId: string,
  versionId: string,
): Promise<{ funnel: Funnel; activatedVersion: FunnelVersionRecord } | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;
  const versions = funnel.versions ?? [];
  const target = versions.find((v) => v.id === versionId);
  if (!target) return null;

  const updated = await saveFunnel({
    ...funnel,
    nodes: JSON.parse(JSON.stringify(target.nodes)),
    edges: JSON.parse(JSON.stringify(target.edges)),
    zones: target.zones ? JSON.parse(JSON.stringify(target.zones)) : funnel.zones,
    mode: target.mode ?? funnel.mode,
    activeVersionId: target.id,
    updatedAt: new Date().toISOString(),
  });

  return { funnel: updated, activatedVersion: target };
}

/**
 * Syncs live node volumes/rates from an external pipeline snapshot JSON (e.g. registro-pipeline.json)
 * matching nodes by exact id, partial label/id tokens, or stage aliases, and records a sync document.
 */
export async function syncPipelineSnapshot(
  funnelId: string,
  rawSnapshot: unknown,
  title = 'Sync Pipeline JSON',
): Promise<{ funnel: Funnel; updatedCount: number; appliedChanges: string[] }> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) {
    throw new Error('Funil não encontrado.');
  }

  const countsByKey = new Map<string, number>();
  const registerKey = (k: string, val: unknown) => {
    const num = Number(val);
    if (!Number.isFinite(num) || num < 0) return;
    countsByKey.set(k.trim().toLowerCase(), num);
  };

  const extractCounts = (obj: unknown) => {
    if (!obj || typeof obj !== 'object') return;
    if (Array.isArray(obj)) {
      for (const item of obj) extractCounts(item);
      return;
    }
    const rec = obj as Record<string, unknown>;
    if (typeof rec.nodeId === 'string' && rec.visitors !== undefined) {
      registerKey(rec.nodeId, rec.visitors);
    }
    if (typeof rec.id === 'string' && (rec.count !== undefined || rec.visitors !== undefined || rec.total !== undefined)) {
      registerKey(rec.id, rec.count ?? rec.visitors ?? rec.total);
    }
    if (typeof rec.stage === 'string' && (rec.count !== undefined || rec.total !== undefined)) {
      registerKey(rec.stage, rec.count ?? rec.total);
    }
    for (const [key, val] of Object.entries(rec)) {
      if (typeof val === 'number') {
        registerKey(key, val);
      } else if (val && typeof val === 'object') {
        if ('counts' in rec || 'etapas' in rec || 'stages' in rec || 'nodeCounts' in rec || 'summary' in rec) {
          extractCounts(val);
        }
      }
    }
  };

  extractCounts(rawSnapshot);

  const normalizeText = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  const appliedChanges: string[] = [];
  let updatedCount = 0;

  const updatedNodes = funnel.nodes.map((node) => {
    const exactMatch = countsByKey.get(node.id.toLowerCase());
    let matchedCount = exactMatch;

    if (matchedCount === undefined) {
      const nodeTokens = normalizeText(`${node.id} ${node.label}`).split(' ').filter((w) => w.length >= 3);
      for (const [k, v] of countsByKey.entries()) {
        const keyNorm = normalizeText(k);
        if (!keyNorm) continue;
        if (normalizeText(node.label).includes(keyNorm) || normalizeText(node.id).includes(keyNorm)) {
          matchedCount = v;
          break;
        }
        const keyTokens = keyNorm.split(' ').filter((w) => w.length >= 3);
        if (keyTokens.length > 0 && keyTokens.every((t) => nodeTokens.includes(t))) {
          matchedCount = v;
          break;
        }
      }
    }

    if (matchedCount === undefined) return node;
    updatedCount++;
    appliedChanges.push(`${node.label}: ${node.metrics.visitors} -> ${matchedCount}`);
    const nextRevenue = node.metrics.avgTicket ? matchedCount * node.metrics.avgTicket : node.metrics.revenue;
    return {
      ...node,
      metrics: {
        ...node.metrics,
        visitors: Math.round(matchedCount),
        revenue: nextRevenue,
      },
    };
  });

  const nodeMap = new Map(updatedNodes.map((n) => [n.id, n]));
  const updatedEdges = funnel.edges.map((e) => {
    const src = nodeMap.get(e.source);
    const dst = nodeMap.get(e.target);
    if (!src || !dst) return e;
    const rate =
      src.metrics.visitors > 0 && dst.metrics.visitors >= 0
        ? Number(Math.min(100, (dst.metrics.visitors / src.metrics.visitors) * 100).toFixed(1))
        : e.conversionRate;
    return {
      ...e,
      volume: dst.metrics.visitors,
      conversionRate: rate,
    };
  });

  const now = new Date().toISOString();
  const docEntry: FunnelDocumentRecord = {
    id: `doc-${crypto.randomBytes(4).toString('hex')}`,
    title,
    kind: 'pipeline_sync',
    content: typeof rawSnapshot === 'string' ? rawSnapshot : JSON.stringify(rawSnapshot, null, 2),
    summary: `Sincronização de métricas reais (${updatedCount} etapas atualizadas).`,
    appliedChanges,
    createdAt: now,
  };

  const saved = await saveFunnel({
    ...funnel,
    nodes: updatedNodes,
    edges: updatedEdges,
    documents: [docEntry, ...(funnel.documents ?? [])].slice(0, 50),
  });

  return { funnel: saved, updatedCount, appliedChanges };
}

export async function updateFunnelMetrics(
  funnelId: string,
  payload: {
    nodes?: Array<{
      nodeId: string;
      visitors?: number;
      conversions?: number;
      conversionRate?: number;
      cost?: number;
      revenue?: number;
      openRate?: number;
      clickRate?: number;
      externalSource?: string;
    }>;
    edges?: Array<{
      edgeId?: string;
      source?: string;
      target?: string;
      conversionRate?: number;
      volume?: number;
    }>;
  },
): Promise<Funnel | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;

  const updatedNodes = funnel.nodes.map((node) => {
    const patch = payload.nodes?.find((p) => p.nodeId === node.id);
    if (!patch) return node;
    const visitors = patch.visitors ?? node.metrics.visitors;
    const conversions = patch.conversions ?? node.metrics.conversions;
    const conversionRate =
      patch.conversionRate ??
      (visitors > 0 ? Number(((conversions / visitors) * 100).toFixed(1)) : node.metrics.conversionRate);
    return {
      ...node,
      externalSource: patch.externalSource ?? node.externalSource ?? 'api',
      metrics: {
        ...node.metrics,
        visitors,
        conversions,
        conversionRate,
        cost: patch.cost ?? node.metrics.cost,
        revenue: patch.revenue ?? node.metrics.revenue,
        openRate: patch.openRate ?? node.metrics.openRate,
        clickRate: patch.clickRate ?? node.metrics.clickRate,
      },
    };
  });

  const nodeMap = new Map(updatedNodes.map((n) => [n.id, n]));
  const updatedEdges = funnel.edges.map((edge) => {
    const patch = payload.edges?.find(
      (p) => p.edgeId === edge.id || (p.source === edge.source && p.target === edge.target),
    );
    if (patch) {
      return {
        ...edge,
        conversionRate: patch.conversionRate ?? edge.conversionRate,
        volume: patch.volume ?? edge.volume,
      };
    }
    const src = nodeMap.get(edge.source);
    const dst = nodeMap.get(edge.target);
    if (src && dst && src.metrics.visitors > 0) {
      return {
        ...edge,
        volume: dst.metrics.visitors,
        conversionRate: Number(Math.min(100, (dst.metrics.visitors / src.metrics.visitors) * 100).toFixed(1)),
      };
    }
    return edge;
  });

  return saveFunnel({
    ...funnel,
    nodes: updatedNodes,
    edges: updatedEdges,
  });
}

export async function ingestFunnelEvent(
  funnelId: string,
  event: {
    nodeId: string;
    leadId?: string;
    sessionId?: string;
    cookieId?: string;
    idempotencyKey?: string;
    occurredAt?: string;
    eventType: FunnelEventRecord['eventType'];
    quantity?: number;
    value?: number;
    source?: string;
    utmSource?: string;
    utmCampaign?: string;
  },
): Promise<Funnel | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;

  const store = readFileStore();
  const idempKey = event.idempotencyKey?.trim() || undefined;
  const nowIso = new Date().toISOString();

  // Real idempotency guard: if this event key already landed on this funnel, ignore duplicate cleanly
  if (idempKey && (funnel.recentEvents ?? []).some((e) => e.idempotencyKey === idempKey)) {
    appendWebhookLogEntry(store, {
      direction: 'inbound',
      provider: event.source ?? 'event_api',
      funnelId,
      eventKey: idempKey,
      status: 'duplicate',
      attempts: 1,
      payloadSummary: `Evento duplicado bloqueado (${event.eventType} · ${idempKey})`,
      rawPayload: event as unknown as Record<string, unknown>,
    });
    return funnel;
  }

  const qty = Math.max(1, Number(event.quantity ?? 1));
  const val = Number(event.value ?? 0);
  const occurredMs = event.occurredAt ? new Date(event.occurredAt).getTime() : Date.now();
  const receivedLate =
    Number.isFinite(occurredMs) && Date.now() - occurredMs > 2 * 60 * 60 * 1000;
  const isPurchaseLike = event.eventType === 'purchase';
  const unattributed =
    isPurchaseLike && !event.utmSource?.trim() && !event.sessionId?.trim() && !event.cookieId?.trim() && !event.leadId?.trim();

  const updatedNodes = funnel.nodes.map((node) => {
    if (node.id !== event.nodeId) return node;
    const isConversion =
      event.eventType === 'purchase' ||
      event.eventType === 'lead' ||
      event.eventType === 'dispatch_click' ||
      event.eventType === 'whatsapp_reply' ||
      event.eventType === 'call_booked';

    const nextVisitors =
      event.eventType === 'page_view' || event.eventType === 'dispatch_sent'
        ? node.metrics.visitors + qty
        : node.metrics.visitors + (isConversion ? 0 : qty);
    const nextConversions = isConversion ? node.metrics.conversions + qty : node.metrics.conversions;
    const finalVisitors = Math.max(nextVisitors, nextConversions);
    const nextRate =
      finalVisitors > 0 ? Number(Math.min(100, (nextConversions / finalVisitors) * 100).toFixed(1)) : 0;

    return {
      ...node,
      externalSource: event.source ?? node.externalSource ?? 'event_api',
      metrics: {
        ...node.metrics,
        visitors: finalVisitors,
        conversions: nextConversions,
        conversionRate: nextRate,
        revenue: node.metrics.revenue + val,
      },
    };
  });

  const nodeMap = new Map(updatedNodes.map((n) => [n.id, n]));
  const updatedEdges = funnel.edges.map((edge) => {
    const src = nodeMap.get(edge.source);
    const dst = nodeMap.get(edge.target);
    if (src && dst && src.metrics.visitors > 0) {
      return {
        ...edge,
        volume: dst.metrics.visitors,
        conversionRate: Number(Math.min(100, (dst.metrics.visitors / src.metrics.visitors) * 100).toFixed(1)),
      };
    }
    return edge;
  });

  const evRecord: FunnelEventRecord = {
    id: `ev-${crypto.randomBytes(4).toString('hex')}`,
    funnelId,
    nodeId: event.nodeId,
    leadId: event.leadId,
    sessionId: event.sessionId,
    cookieId: event.cookieId,
    idempotencyKey: idempKey,
    identityKey: event.leadId || event.cookieId || event.sessionId,
    unattributed: unattributed || undefined,
    receivedLate: receivedLate || undefined,
    eventType: event.eventType,
    value: val,
    quantity: qty,
    source: event.source ?? 'api',
    utmSource: event.utmSource,
    utmCampaign: event.utmCampaign,
    createdAt: Number.isFinite(occurredMs) && event.occurredAt ? new Date(occurredMs).toISOString() : nowIso,
  };

  if (unattributed || receivedLate) {
    appendWebhookLogEntry(store, {
      direction: 'inbound',
      provider: event.source ?? 'event_api',
      funnelId,
      eventKey: idempKey ?? evRecord.id,
      status: 'success',
      attempts: 1,
      payloadSummary: unattributed
        ? `Compra sem origem aguardando conciliação (${evRecord.id})`
        : `Evento atrasado reconciliado (${event.eventType})`,
    });
  }

  return saveFunnel({
    ...funnel,
    nodes: updatedNodes,
    edges: updatedEdges,
    recentEvents: [evRecord, ...(funnel.recentEvents ?? [])].slice(0, 5000),
  });
}

// ============================================================================
// Lead Records, Message Thread, Round-Robin Routing & Operational Hot Queue
// ============================================================================
export async function createOrUpsertLead(
  funnelId: string,
  input: {
    name: string;
    phone?: string;
    email?: string;
    cookieId?: string;
    legalBasis?: LegalBasisType;
    idempotencyKey?: string;
    currentNodeId?: string;
    stageStatus?: LeadStageStatus;
    classification?: LeadClassification;
    owner?: string;
    utmSource?: string;
    utmCampaign?: string;
    lastMessage?: string;
    whatsappWindowExpiresAt?: string | null;
    nextFollowUpAt?: string | null;
    nextStep?: string;
    dealValue?: number;
    source?: string;
  },
): Promise<{ funnel: Funnel; lead: LeadRecord } | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;

  const now = new Date().toISOString();
  const targetNodeId =
    input.currentNodeId && funnel.nodes.some((n) => n.id === input.currentNodeId)
      ? input.currentNodeId
      : funnel.nodes[0]?.id ?? 'root';

  const normalizedEmail = (input.email ?? '').trim().toLowerCase();
  const normalizedPhone = (input.phone ?? '').trim();
  const phoneDigits = normalizedPhone.replace(/\D/g, '');
  const normalizedCookie = input.cookieId?.trim() || undefined;

  // Identity stitching: match same person across ad click (cookie), WhatsApp (phone), and checkout (email)
  const existing = funnel.leads.find((l) => {
    const lDigits = (l.phone ?? '').replace(/\D/g, '');
    return (
      (normalizedEmail && l.email.toLowerCase() === normalizedEmail) ||
      (phoneDigits.length >= 8 && lDigits.length >= 8 && lDigits.slice(-9) === phoneDigits.slice(-9)) ||
      (normalizedCookie && (l.cookieId === normalizedCookie || (l.identityAliases ?? []).includes(normalizedCookie)))
    );
  });

  // Check LGPD suppression status on brand or global level
  const isSuppressed = isContactSuppressed({
    email: normalizedEmail || existing?.email,
    phone: normalizedPhone || existing?.phone,
    brandId: funnel.brandId,
  });

  // Round-robin owner assignment when roster is configured and no owner explicitly passed
  const roster = funnel.ownerRoster && funnel.ownerRoster.length > 0
    ? funnel.ownerRoster
    : ['Ana · Recuperação', 'Bruno · Closer'];
  const roundRobinOwner = roster[funnel.leads.length % roster.length];

  let lead: LeadRecord;
  let nextLeads: LeadRecord[];

  const newMsgEntry: LeadMessageEntry | null = input.lastMessage?.trim()
    ? {
        id: `msg-${crypto.randomBytes(4).toString('hex')}`,
        direction: input.source?.includes('outbound') ? 'outbound' : 'inbound',
        text: input.lastMessage.trim(),
        sender: input.name || existing?.name || 'Lead',
        channel: input.source?.includes('email') ? 'email' : 'whatsapp',
        createdAt: now,
      }
    : null;

  const newTouchpoint = {
    id: `tp-${crypto.randomBytes(4).toString('hex')}`,
    type:
      input.stageStatus === 'ganho'
        ? ('purchase' as const)
        : input.source?.includes('whatsapp')
          ? ('whatsapp_reply' as const)
          : input.source?.includes('hotmart') || input.source?.includes('kiwify')
            ? ('checkout' as const)
            : input.utmSource
              ? ('ad_click' as const)
              : ('manual' as const),
    label: input.lastMessage?.trim() || `${input.source ?? 'manual'} (${targetNodeId})`,
    source: input.utmSource ?? input.source,
    utmCampaign: input.utmCampaign,
    cookieId: normalizedCookie,
    nodeId: targetNodeId,
    value: input.stageStatus === 'ganho' ? input.dealValue ?? 0 : undefined,
    createdAt: now,
  };

  if (existing) {
    const prevMessages = existing.messages ?? (existing.lastMessage
      ? [
          {
            id: `msg-init-${existing.id}`,
            direction: 'inbound' as const,
            text: existing.lastMessage,
            sender: existing.name,
            channel: 'whatsapp' as const,
            createdAt: existing.updatedAt,
          },
        ]
      : []);
    const nextMessages = newMsgEntry ? [...prevMessages, newMsgEntry].slice(-40) : prevMessages;
    const aliases = Array.from(
      new Set([
        ...(existing.identityAliases ?? []),
        ...(normalizedEmail ? [normalizedEmail] : []),
        ...(phoneDigits.length >= 8 ? [phoneDigits] : []),
        ...(normalizedCookie ? [normalizedCookie] : []),
      ]),
    );

    lead = {
      ...existing,
      name: input.name || existing.name,
      email: existing.email || normalizedEmail,
      phone: existing.phone || normalizedPhone,
      cookieId: existing.cookieId || normalizedCookie,
      identityAliases: aliases,
      touchpoints: [newTouchpoint, ...(existing.touchpoints ?? [])].slice(0, 30),
      legalBasis: input.legalBasis ?? existing.legalBasis ?? 'consentimento',
      consentedAt: existing.consentedAt ?? now,
      optedOut: isSuppressed ? true : existing.optedOut,
      currentNodeId: input.currentNodeId ?? existing.currentNodeId,
      stageStatus: input.stageStatus ?? existing.stageStatus,
      classification: input.classification ?? existing.classification,
      owner: input.owner ?? existing.owner,
      utmSource: existing.utmSource ?? input.utmSource,
      utmCampaign: existing.utmCampaign ?? input.utmCampaign,
      lastMessage: input.lastMessage ?? existing.lastMessage,
      messages: nextMessages,
      whatsappWindowExpiresAt:
        input.whatsappWindowExpiresAt !== undefined
          ? input.whatsappWindowExpiresAt
          : existing.whatsappWindowExpiresAt,
      nextFollowUpAt:
        input.nextFollowUpAt !== undefined ? input.nextFollowUpAt : existing.nextFollowUpAt,
      nextStep: input.nextStep ?? existing.nextStep,
      dealValue: input.dealValue !== undefined ? input.dealValue : existing.dealValue,
      source: input.source ?? existing.source,
      updatedAt: now,
    };
    nextLeads = funnel.leads.map((l) => (l.id === existing.id ? lead : l));
  } else {
    const aliases = Array.from(
      new Set([
        ...(normalizedEmail ? [normalizedEmail] : []),
        ...(phoneDigits.length >= 8 ? [phoneDigits] : []),
        ...(normalizedCookie ? [normalizedCookie] : []),
      ]),
    );
    lead = {
      id: `ld-${crypto.randomBytes(4).toString('hex')}`,
      funnelId,
      currentNodeId: targetNodeId,
      name: input.name.trim() || 'Lead Sem Nome',
      phone: normalizedPhone,
      email: normalizedEmail,
      cookieId: normalizedCookie,
      identityAliases: aliases,
      touchpoints: [newTouchpoint],
      legalBasis: input.legalBasis ?? 'consentimento',
      consentedAt: now,
      optedOut: isSuppressed || undefined,
      optedOutAt: isSuppressed ? now : undefined,
      stageStatus: input.stageStatus ?? 'novo',
      classification: input.classification ?? 'quente',
      owner: input.owner?.trim() || roundRobinOwner,
      utmSource: input.utmSource,
      utmCampaign: input.utmCampaign,
      lastMessage: input.lastMessage,
      messages: newMsgEntry ? [newMsgEntry] : [],
      whatsappWindowExpiresAt:
        input.whatsappWindowExpiresAt !== undefined
          ? input.whatsappWindowExpiresAt
          : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      nextFollowUpAt:
        input.nextFollowUpAt !== undefined
          ? input.nextFollowUpAt
          : new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      nextStep: input.nextStep ?? 'Qualificar e enviar próxima etapa',
      dealValue: input.dealValue ?? 0,
      source: input.source ?? 'manual',
      createdAt: now,
      updatedAt: now,
    };
    nextLeads = [lead, ...funnel.leads];
  }

  const saved = await saveFunnel({
    ...funnel,
    leads: nextLeads,
  });

  // Also log event on target node (respects idempotencyKey when provided)
  const withEvent = await ingestFunnelEvent(saved.id, {
    nodeId: lead.currentNodeId,
    leadId: lead.id,
    sessionId: normalizedCookie || lead.id,
    cookieId: normalizedCookie,
    idempotencyKey: input.idempotencyKey,
    eventType: lead.stageStatus === 'ganho' ? 'purchase' : 'lead',
    quantity: 1,
    value: lead.stageStatus === 'ganho' ? lead.dealValue : 0,
    source: lead.source,
    utmSource: lead.utmSource,
    utmCampaign: lead.utmCampaign,
  });

  return { funnel: withEvent ?? saved, lead };
}

export async function updateLeadRecord(
  funnelId: string,
  leadId: string,
  patch: Partial<LeadRecord>,
): Promise<{ funnel: Funnel; lead: LeadRecord } | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;

  let updatedLead: LeadRecord | null = null;
  const nextLeads = funnel.leads.map((l) => {
    if (l.id !== leadId) return l;
    updatedLead = {
      ...l,
      ...patch,
      id: l.id,
      funnelId: l.funnelId,
      updatedAt: new Date().toISOString(),
    };
    return updatedLead;
  });

  if (!updatedLead) return null;
  const saved = await saveFunnel({ ...funnel, leads: nextLeads });
  return { funnel: saved, lead: updatedLead };
}

export async function sendLeadMessage(
  funnelId: string,
  leadId: string,
  input: {
    text: string;
    channel?: 'whatsapp' | 'email' | 'sms';
    templateName?: string;
    sender?: string;
  },
): Promise<{
  funnel: Funnel;
  lead: LeadRecord;
  message: LeadMessageEntry;
  deliveryProvider: 'whatsapp_cloud_api' | 'evolution_api' | 'local_queue';
}> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) throw new Error('Funil não encontrado.');
  const lead = funnel.leads.find((l) => l.id === leadId);
  if (!lead) throw new Error('Lead não encontrado.');

  // LGPD global opt-out suppression check
  if (
    lead.optedOut ||
    lead.anonymized ||
    isContactSuppressed({ email: lead.email, phone: lead.phone, brandId: funnel.brandId })
  ) {
    const store = readFileStore();
    appendWebhookLogEntry(store, {
      direction: 'outbound',
      provider: input.channel ?? 'whatsapp',
      funnelId,
      status: 'blocked_lgpd',
      attempts: 1,
      payloadSummary: `Envio bloqueado pela lista de opt-out LGPD (${lead.name})`,
    });
    throw new Error('Envio bloqueado: este contato pediu descadastro (opt-out LGPD) nesta marca.');
  }

  const channel = input.channel ?? 'whatsapp';
  const cleanText = input.text.trim();
  if (!cleanText && !input.templateName) {
    throw new Error('Texto da mensagem ou template HSM é obrigatório.');
  }

  // Enforce Meta 24h Window rule for WhatsApp free-form messages
  if (channel === 'whatsapp' && lead.whatsappWindowExpiresAt) {
    const expired = new Date(lead.whatsappWindowExpiresAt).getTime() <= Date.now();
    if (expired && !input.templateName) {
      throw new Error(
        'Janela de 24h do WhatsApp expirada. Selecione um template HSM aprovado pela Meta para reabrir o atendimento.',
      );
    }
  }

  let deliveryProvider: 'whatsapp_cloud_api' | 'evolution_api' | 'local_queue' = 'local_queue';
  const cleanPhone = lead.phone.replace(/\D/g, '');

  // Real outbound dispatch via WhatsApp Cloud API if configured on server
  const waToken = process.env.WHATSAPP_CLOUD_TOKEN?.trim();
  const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const evoUrl = process.env.EVOLUTION_API_URL?.trim();
  const evoKey = process.env.EVOLUTION_API_KEY?.trim();
  const evoInstance = process.env.EVOLUTION_INSTANCE?.trim();

  if (channel === 'whatsapp' && cleanPhone) {
    if (waToken && waPhoneId) {
      const payload = input.templateName
        ? {
            messaging_product: 'whatsapp',
            to: cleanPhone,
            type: 'template',
            template: { name: input.templateName, language: { code: 'pt_BR' } },
          }
        : {
            messaging_product: 'whatsapp',
            to: cleanPhone,
            type: 'text',
            text: { body: cleanText },
          };
      const resp = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(waPhoneId)}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${waToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      if (!resp.ok) {
        const errBody = await resp.text().catch(() => '');
        throw new Error(`WhatsApp Cloud API retornou HTTP ${resp.status}: ${errBody.slice(0, 180)}`);
      }
      deliveryProvider = 'whatsapp_cloud_api';
    } else if (evoUrl && evoKey && evoInstance) {
      const base = evoUrl.replace(/\/$/, '');
      const resp = await fetch(`${base}/message/sendText/${encodeURIComponent(evoInstance)}`, {
        method: 'POST',
        headers: {
          apikey: evoKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          number: cleanPhone,
          text: input.templateName ? `[HSM: ${input.templateName}] ${cleanText}` : cleanText,
        }),
      });
      if (!resp.ok) {
        const errBody = await resp.text().catch(() => '');
        throw new Error(`Evolution API retornou HTTP ${resp.status}: ${errBody.slice(0, 180)}`);
      }
      deliveryProvider = 'evolution_api';
    }
  }

  const now = new Date().toISOString();
  const messageEntry: LeadMessageEntry = {
    id: `msg-${crypto.randomBytes(4).toString('hex')}`,
    direction: 'outbound',
    text: input.templateName ? `[Template ${input.templateName}] ${cleanText}` : cleanText,
    sender: input.sender?.trim() || lead.owner || 'Atendimento',
    channel,
    templateName: input.templateName,
    createdAt: now,
  };

  const prevMessages =
    lead.messages ??
    (lead.lastMessage
      ? [
          {
            id: `msg-prev-${lead.id}`,
            direction: 'inbound' as const,
            text: lead.lastMessage,
            sender: lead.name,
            channel: 'whatsapp' as const,
            createdAt: lead.updatedAt,
          },
        ]
      : []);

  const updatedLead: LeadRecord = {
    ...lead,
    stageStatus: lead.stageStatus === 'novo' ? 'em_conversa' : lead.stageStatus,
    lastMessage: messageEntry.text,
    messages: [...prevMessages, messageEntry].slice(-40),
    updatedAt: now,
  };

  const saved = await saveFunnel({
    ...funnel,
    leads: funnel.leads.map((l) => (l.id === leadId ? updatedLead : l)),
  });

  const withEvent = await ingestFunnelEvent(saved.id, {
    nodeId: lead.currentNodeId,
    leadId: lead.id,
    sessionId: lead.id,
    eventType: 'dispatch_sent',
    quantity: 1,
    value: 0,
    source: deliveryProvider,
  });

  return {
    funnel: withEvent ?? saved,
    lead: updatedLead,
    message: messageEntry,
    deliveryProvider,
  };
}

export async function advanceLeadStage(
  funnelId: string,
  leadId: string,
  explicitTargetNodeId?: string,
): Promise<{ funnel: Funnel; lead: LeadRecord } | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;
  const lead = funnel.leads.find((l) => l.id === leadId);
  if (!lead) return null;

  let targetNodeId = explicitTargetNodeId;
  if (!targetNodeId) {
    const outEdge = funnel.edges.find((e) => e.source === lead.currentNodeId);
    targetNodeId = outEdge?.target ?? lead.currentNodeId;
  }

  const targetNode = funnel.nodes.find((n) => n.id === targetNodeId);
  const isPurchaseNode =
    targetNode?.type === 'purchase' || targetNode?.type === 'contract_won' || targetNode?.type === 'upsell';

  const nextStageStatus: LeadStageStatus = isPurchaseNode
    ? 'ganho'
    : targetNode?.type === 'checkout'
      ? 'aguardando_pagamento'
      : 'em_conversa';

  const now = new Date().toISOString();
  const sysMsg: LeadMessageEntry = {
    id: `msg-${crypto.randomBytes(4).toString('hex')}`,
    direction: 'system',
    text: `Etapa alterada para "${targetNode?.label ?? targetNodeId}"`,
    sender: 'VektorFunnel',
    channel: 'system',
    createdAt: now,
  };

  const updatedLead: LeadRecord = {
    ...lead,
    currentNodeId: targetNodeId,
    stageStatus: nextStageStatus,
    messages: [...(lead.messages ?? []), sysMsg].slice(-40),
    nextFollowUpAt: isPurchaseNode ? null : new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
    nextStep: targetNode?.whatsappConfig?.nextStep || `Avançou para ${targetNode?.label ?? 'próxima etapa'}`,
    dealValue:
      lead.dealValue > 0
        ? lead.dealValue
        : targetNode?.metrics.avgTicket ?? 0,
    updatedAt: now,
  };

  const saved = await saveFunnel({
    ...funnel,
    leads: funnel.leads.map((l) => (l.id === leadId ? updatedLead : l)),
  });

  const withEvent = await ingestFunnelEvent(saved.id, {
    nodeId: targetNodeId,
    leadId,
    sessionId: leadId,
    eventType: isPurchaseNode ? 'purchase' : 'lead',
    quantity: 1,
    value: isPurchaseNode ? updatedLead.dealValue : 0,
    source: 'lead_queue_advance',
  });

  return { funnel: withEvent ?? saved, lead: updatedLead };
}

export async function syncFunnelMetricsFromRecords(funnelId: string): Promise<Funnel | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;
  const synced = recalculateMetricsFromRecords(funnel);
  return saveFunnel(synced);
}

// ============================================================================
// Variations
// ============================================================================
export async function addVariation(
  funnelId: string,
  variationInput: Omit<FunnelVariation, 'id' | 'funnelId' | 'createdAt'>,
): Promise<FunnelVariation | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;

  const newVar: FunnelVariation = {
    ...variationInput,
    id: `var-${crypto.randomBytes(4).toString('hex')}`,
    funnelId,
    createdAt: new Date().toISOString(),
  };

  await saveFunnel({
    ...funnel,
    variations: [newVar, ...funnel.variations],
  });
  return newVar;
}

export async function toggleVariation(
  funnelId: string,
  variationId: string,
  isActive: boolean,
): Promise<FunnelVariation | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;

  let target: FunnelVariation | null = null;
  const nextVariations = funnel.variations.map((v) => {
    if (v.id === variationId) {
      target = { ...v, isActive };
      return target;
    }
    return v;
  });

  if (!target) return null;
  await saveFunnel({ ...funnel, variations: nextVariations });
  return target;
}

export async function updateVariation(
  funnelId: string,
  variationId: string,
  patch: Partial<Pick<FunnelVariation, 'isActive' | 'nodes' | 'edges' | 'name' | 'hypothesis' | 'abStats'>>,
): Promise<FunnelVariation | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;

  let target: FunnelVariation | null = null;
  const nextVariations = funnel.variations.map((v) => {
    if (v.id === variationId) {
      const nextNodes = Array.isArray(patch.nodes) ? patch.nodes : v.nodes;
      const nextEdges = Array.isArray(patch.edges) ? patch.edges : v.edges;
      const sim = simulateFunnelFlow(nextNodes, nextEdges);
      const baseKpis = computeFunnelKPIs(funnel);
      const varKpis = computeFunnelKPIs({ nodes: sim.nodes, edges: sim.edges });

      target = {
        ...v,
        isActive: patch.isActive !== undefined ? patch.isActive : v.isActive,
        name: typeof patch.name === 'string' ? patch.name : v.name,
        hypothesis: typeof patch.hypothesis === 'string' ? patch.hypothesis : v.hypothesis,
        abStats: patch.abStats !== undefined ? patch.abStats : v.abStats,
        nodes: sim.nodes,
        edges: sim.edges,
        projectedRevenueDelta: Math.round(varKpis.totalRevenue - baseKpis.totalRevenue),
        projectedConversionRate: varKpis.globalConversionRate,
      };
      return target;
    }
    return v;
  });

  if (!target) return null;
  await saveFunnel({ ...funnel, variations: nextVariations });
  return target;
}

export async function applyVariationToFunnel(funnelId: string, variationId: string): Promise<Funnel | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;
  const variation = funnel.variations.find((v) => v.id === variationId);
  if (!variation) return null;

  const layouted = autoLayoutFunnel(variation.nodes, variation.edges);
  return saveFunnel({
    ...funnel,
    nodes: layouted,
    edges: variation.edges,
    variations: funnel.variations.map((v) => (v.id === variationId ? { ...v, isActive: true } : v)),
  });
}

export async function deleteVariation(funnelId: string, variationId: string): Promise<boolean> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return false;
  const next = funnel.variations.filter((v) => v.id !== variationId);
  if (next.length === funnel.variations.length) return false;
  await saveFunnel({ ...funnel, variations: next });
  return true;
}

// ============================================================================
// API Keys
// ============================================================================
function toPublicApiKey(k: StoredApiKey): ApiKeyRecord {
  return {
    id: k.id,
    name: k.name,
    prefix: k.prefix,
    maskedKey: `${k.prefix}••••••••••••`,
    scopes: k.scopes,
    lastUsedAt: k.lastUsedAt,
    createdAt: k.createdAt,
  };
}

export async function listApiKeys(): Promise<ApiKeyRecord[]> {
  const prisma = getPrisma();
  if (prisma) {
    const rows = await prisma.apiKey.findMany({ orderBy: { createdAt: 'desc' } });
    if (rows.length === 0) {
      const seed = createInitialData();
      for (const k of seed.apiKeys) {
        await prisma.apiKey.create({
          data: {
            id: k.id,
            name: k.name,
            prefix: k.prefix,
            keyHash: k.keyHash,
            scopes: k.scopes,
            createdAt: new Date(k.createdAt),
          },
        });
      }
      return seed.apiKeys.map(toPublicApiKey);
    }
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      prefix: r.prefix,
      maskedKey: `${r.prefix}••••••••••••`,
      scopes: r.scopes,
      lastUsedAt: r.lastUsedAt ? r.lastUsedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  return readFileStore().apiKeys.map(toPublicApiKey);
}

export async function createApiKey(
  name: string,
  scopes: string[] = ['funnels:read', 'funnels:write', 'metrics:write', 'mcp:execute'],
): Promise<{ record: ApiKeyRecord; rawKey: string }> {
  const rawKey = `fnl_live_${crypto.randomBytes(16).toString('hex')}`;
  const prefix = rawKey.slice(0, 12);
  const now = new Date().toISOString();
  const stored: StoredApiKey = {
    id: `key-${crypto.randomBytes(4).toString('hex')}`,
    name: name.trim() || 'Nova Chave API',
    prefix,
    keyHash: hashKey(rawKey),
    scopes,
    lastUsedAt: null,
    createdAt: now,
  };

  const prisma = getPrisma();
  if (prisma) {
    await prisma.apiKey.create({
      data: {
        id: stored.id,
        name: stored.name,
        prefix: stored.prefix,
        keyHash: stored.keyHash,
        scopes: stored.scopes,
        createdAt: new Date(stored.createdAt),
      },
    });
  } else {
    const store = readFileStore();
    store.apiKeys.unshift(stored);
    writeFileStore(store);
  }

  return { record: toPublicApiKey(stored), rawKey };
}

export async function revokeApiKey(id: string): Promise<boolean> {
  const prisma = getPrisma();
  if (prisma) {
    const res = await prisma.apiKey.deleteMany({ where: { id } });
    return res.count > 0;
  }
  const store = readFileStore();
  const prev = store.apiKeys.length;
  store.apiKeys = store.apiKeys.filter((k) => k.id !== id);
  if (store.apiKeys.length !== prev) {
    writeFileStore(store);
    return true;
  }
  return false;
}

export async function verifyApiKeyWithScopes(
  rawToken: string,
): Promise<{ valid: boolean; scopes: string[] }> {
  const hashed = hashKey(rawToken);
  const prisma = getPrisma();
  if (prisma) {
    const found = await prisma.apiKey.findUnique({ where: { keyHash: hashed } });
    if (!found) return { valid: false, scopes: [] };
    await prisma.apiKey.update({ where: { id: found.id }, data: { lastUsedAt: new Date() } });
    return { valid: true, scopes: found.scopes };
  }
  const store = readFileStore();
  const match = store.apiKeys.find((k) => k.keyHash === hashed);
  if (!match) return { valid: false, scopes: [] };
  match.lastUsedAt = new Date().toISOString();
  writeFileStore(store);
  return { valid: true, scopes: match.scopes };
}

export async function verifyApiKey(rawToken: string): Promise<boolean> {
  const res = await verifyApiKeyWithScopes(rawToken);
  return res.valid;
}

export function getStorageMode(): 'postgresql-prisma' | 'local-file' {
  return process.env.DATABASE_URL?.trim() ? 'postgresql-prisma' : 'local-file';
}

export function summarizeFunnelForApi(funnel: Funnel) {
  return {
    id: funnel.id,
    name: funnel.name,
    description: funnel.description,
    category: funnel.category,
    status: funnel.status,
    mode: funnel.mode,
    companyId: funnel.companyId,
    brandId: funnel.brandId,
    nodeCount: funnel.nodes.length,
    edgeCount: funnel.edges.length,
    leadsCount: funnel.leads?.length ?? 0,
    activeVariationsCount: funnel.variations.filter((v) => v.isActive).length,
    totalVariationsCount: funnel.variations.length,
    kpis: computeFunnelKPIs(funnel),
    updatedAt: funnel.updatedAt,
  };
}

