import crypto from 'node:crypto';
import { autoLayoutFunnel } from '../shared/autoLayout.ts';
import {
  buildLayeredJsonBundle,
  computeChildFunnelRollup,
  mergeEdgesUnique,
  mergeNodesSafe,
  wouldCreateCycle,
  type IncrementalFeedMode,
  type LayeredJsonBundle,
} from '../shared/fractalFunnel.ts';
import {
  NODE_CATALOG,
  type BrandRecord,
  type CompanyRecord,
  type EdgeKind,
  type Funnel,
  type FunnelCategory,
  type FunnelEdge,
  type FunnelInterfacePort,
  type FunnelMetricSyncMode,
  type FunnelNode,
  type FunnelOwnerEntityType,
  type FunnelZone,
  type NodeCategory,
  type NodeOpsRules,
  type NodeSubflow,
  type NodeTypeId,
  type ProductRecord,
  type SubfunnelRelationMode,
} from '../shared/types.ts';
import {
  appendVersionSnapshotToFunnel,
  getFunnel,
  listFunnels,
  saveFunnel,
} from './store.ts';
import {
  listEnterpriseCatalog,
  updateBrand,
  updateCompany,
  updateProduct,
} from './storeEnterprise.ts';
import { getPrisma, readFileStore, writeFileStore } from './storeRuntime.ts';


function buildStarterSubfunnelGraph(ownerLabel: string): {
  nodes: FunnelNode[];
  edges: FunnelEdge[];
  ports: NonNullable<Funnel['interfacePorts']>;
} {
  const inId = `sub-in-${crypto.randomBytes(2).toString('hex')}`;
  const midId = `sub-mid-${crypto.randomBytes(2).toString('hex')}`;
  const outOkId = `sub-ok-${crypto.randomBytes(2).toString('hex')}`;
  const outAltId = `sub-alt-${crypto.randomBytes(2).toString('hex')}`;

  return {
    nodes: [
      {
        id: inId,
        type: 'landing',
        category: 'page',
        label: `Entrada · ${ownerLabel}`,
        subtitle: 'Porta de entrada da camada',
        x: 60,
        y: 120,
        metrics: { visitors: 1000, conversions: 650, conversionRate: 65, cost: 0, revenue: 0 },
      },
      {
        id: midId,
        type: 'condition_if',
        category: 'action',
        label: 'Ação Principal / Retenção',
        subtitle: 'Etapa central interna',
        x: 420,
        y: 120,
        metrics: { visitors: 650, conversions: 260, conversionRate: 40, cost: 0, revenue: 0 },
      },
      {
        id: outOkId,
        type: 'purchase',
        category: 'action',
        label: 'Saída Positiva (Avança)',
        subtitle: 'Retorna para o fluxo mãe',
        x: 780,
        y: 40,
        metrics: { visitors: 260, conversions: 260, conversionRate: 100, cost: 0, revenue: 0 },
      },
      {
        id: outAltId,
        type: 'wa_no_reply',
        category: 'action',
        label: 'Saída Alternativa / Recuperação',
        subtitle: 'Retorna para follow-up',
        x: 780,
        y: 250,
        metrics: { visitors: 390, conversions: 0, conversionRate: 0, cost: 0, revenue: 0 },
      },
    ],
    edges: [
      {
        id: `e-${crypto.randomBytes(2).toString('hex')}`,
        source: inId,
        target: midId,
        label: 'Engajou',
        conversionRate: 65,
        volume: 650,
        edgeKind: 'default',
      },
      {
        id: `e-${crypto.randomBytes(2).toString('hex')}`,
        source: midId,
        target: outOkId,
        label: 'Avançou',
        conversionRate: 40,
        volume: 260,
        edgeKind: 'positive',
      },
      {
        id: `e-${crypto.randomBytes(2).toString('hex')}`,
        source: midId,
        target: outAltId,
        label: 'Não avançou',
        conversionRate: 60,
        volume: 390,
        edgeKind: 'recovery',
      },
    ],
    ports: [
      { id: `p-in-${inId}`, direction: 'in', label: `Entrada · ${ownerLabel}`, nodeId: inId },
      { id: `p-out-${outOkId}`, direction: 'out', label: 'Avançou (CTA / Sim)', nodeId: outOkId },
      { id: `p-out-${outAltId}`, direction: 'out', label: 'Recuperação / Saída', nodeId: outAltId },
    ],
  };
}

export async function createSubfunnelForEntity(input: {
  name?: string;
  description?: string;
  ownerEntityType: FunnelOwnerEntityType;
  ownerEntityId: string;
  ownerEntityLabel: string;
  parentFunnelId?: string;
  companyId?: string;
  brandId?: string;
  category?: FunnelCategory;
  migrateLegacySubflow?: boolean;
  syncMode?: FunnelMetricSyncMode;
  emptyMode?: boolean;
  nodes?: FunnelNode[];
  edges?: FunnelEdge[];
  zones?: FunnelZone[];
}): Promise<{ childFunnel: Funnel; parentFunnel: Funnel | null }> {
  const [allFunnels, catalog] = await Promise.all([listFunnels(), listEnterpriseCatalog()]);
  const now = new Date().toISOString();

  const parentFunnel: Funnel | null = input.parentFunnelId
    ? allFunnels.find((f) => f.id === input.parentFunnelId) ?? null
    : null;

  let resolvedCompanyId = input.companyId ?? parentFunnel?.companyId;
  let resolvedBrandId = input.brandId ?? parentFunnel?.brandId;
  let inheritedRoster = parentFunnel?.ownerRoster ? [...parentFunnel.ownerRoster] : undefined;

  if (input.ownerEntityType === 'company') {
    const comp = catalog.companies.find((c) => c.id === input.ownerEntityId);
    if (comp) {
      resolvedCompanyId = comp.id;
      inheritedRoster = comp.ownerRoster ? [...comp.ownerRoster] : inheritedRoster;
    }
  } else if (input.ownerEntityType === 'brand') {
    const br = catalog.brands.find((b) => b.id === input.ownerEntityId);
    if (br) {
      resolvedCompanyId = br.companyId;
      resolvedBrandId = br.id;
      inheritedRoster = br.ownerRoster ? [...br.ownerRoster] : inheritedRoster;
    }
  } else if (input.ownerEntityType === 'product') {
    const prod = catalog.products.find((p) => p.id === input.ownerEntityId);
    if (prod) {
      resolvedCompanyId = prod.companyId;
      resolvedBrandId = prod.brandId;
    }
  }

  let initialNodes: FunnelNode[] = input.nodes ?? [];
  let initialEdges: FunnelEdge[] = input.edges ?? [];
  let initialZones: FunnelZone[] | undefined = input.zones;
  let initialPorts: Funnel['interfacePorts'] = [];

  if (
    input.migrateLegacySubflow &&
    parentFunnel &&
    input.ownerEntityType === 'node'
  ) {
    const parentNode = parentFunnel.nodes.find((n) => n.id === input.ownerEntityId);
    if (parentNode?.subflow?.nodes?.length) {
      initialNodes = JSON.parse(JSON.stringify(parentNode.subflow.nodes));
      initialEdges = JSON.parse(JSON.stringify(parentNode.subflow.edges ?? []));
      initialZones = parentNode.subflow.zones ? JSON.parse(JSON.stringify(parentNode.subflow.zones)) : undefined;
    }
  }

  if (initialNodes.length === 0) {
    if (!input.emptyMode) {
      const starter = buildStarterSubfunnelGraph(input.ownerEntityLabel || 'Subfunil');
      initialNodes = starter.nodes;
      initialEdges = starter.edges;
      initialPorts = starter.ports;
    }
  } else if (!input.nodes?.length || input.nodes.every((n) => n.x === 0 && n.y === 0)) {
    initialNodes = autoLayoutFunnel(initialNodes, initialEdges);
  }

  const childFunnel: Funnel = {
    id: `fnl-${crypto.randomBytes(4).toString('hex')}`,
    name: input.name?.trim() || `Subfunil · ${input.ownerEntityLabel}`,
    description:
      input.description?.trim() ||
      `Camada interna vinculada a ${input.ownerEntityLabel}.`,
    category: input.category ?? parentFunnel?.category ?? 'perpetuo',
    status: 'ativo',
    mode: parentFunnel?.mode ?? 'simulate',
    currency: parentFunnel?.currency ?? 'BRL',
    companyId: resolvedCompanyId,
    brandId: resolvedBrandId,
    parentFunnelId: parentFunnel?.id,
    ownerEntityType: input.ownerEntityType,
    ownerEntityId: input.ownerEntityId,
    ownerEntityLabel: input.ownerEntityLabel,
    isSubfunnel: true,
    interfacePorts: initialPorts,
    metricSyncMode: input.syncMode ?? 'manual',
    subfunnelLinks: {},
    zones: initialZones,
    ownerRoster: inheritedRoster,
    nodes: initialNodes,
    edges: initialEdges,
    leads: [],
    variations: [],
    recentEvents: [],
    createdAt: now,
    updatedAt: now,
  };

  await saveFunnel(childFunnel);

  let updatedParent: Funnel | null = parentFunnel;
  // Wire back-reference on owner entity (works on both PostgreSQL/Prisma and local file store)
  if (input.ownerEntityType === 'company') {
    await updateCompany(input.ownerEntityId, { childFunnelId: childFunnel.id });
  } else if (input.ownerEntityType === 'brand') {
    await updateBrand(input.ownerEntityId, { childFunnelId: childFunnel.id });
  } else if (input.ownerEntityType === 'product') {
    await updateProduct(input.ownerEntityId, { childFunnelId: childFunnel.id });
  } else if (parentFunnel && input.ownerEntityType === 'node') {
    updatedParent = await saveFunnel({
      ...parentFunnel,
      nodes: parentFunnel.nodes.map((n) =>
        n.id === input.ownerEntityId
          ? {
              ...n,
              childFunnelId: childFunnel.id,
              childFunnelRelation: 'owned',
              childFunnelSyncMode: input.syncMode ?? 'manual',
            }
          : n,
      ),
      updatedAt: now,
    });
  } else if (parentFunnel) {
    const linkKey =
      input.ownerEntityType === 'funnel'
        ? `funnel:${childFunnel.id}`
        : `${input.ownerEntityType}:${input.ownerEntityId}`;
    updatedParent = await saveFunnel({
      ...parentFunnel,
      subfunnelLinks: {
        ...(parentFunnel.subfunnelLinks ?? {}),
        [linkKey]: childFunnel.id,
      },
      updatedAt: now,
    });
  }

  return { childFunnel, parentFunnel: updatedParent };
}

export async function linkExistingSubfunnel(input: {
  childFunnelId: string;
  ownerEntityType: FunnelOwnerEntityType;
  ownerEntityId: string;
  ownerEntityLabel?: string;
  parentFunnelId?: string;
  relation?: SubfunnelRelationMode;
  syncMode?: FunnelMetricSyncMode;
}): Promise<{ childFunnel: Funnel; parentFunnel: Funnel | null }> {
  const allFunnels = await listFunnels();
  const now = new Date().toISOString();
  const childFunnel = allFunnels.find((f) => f.id === input.childFunnelId);
  if (!childFunnel) {
    throw new Error('Funil filho não encontrado.');
  }

  const parentFunnel = input.parentFunnelId
    ? allFunnels.find((f) => f.id === input.parentFunnelId) ?? null
    : null;

  if (parentFunnel && wouldCreateCycle(allFunnels, parentFunnel.id, childFunnel.id)) {
    throw new Error('Vínculo bloqueado: criaria um loop infinito entre funil pai e filho.');
  }

  const relation: SubfunnelRelationMode = input.relation ?? 'linked';
  const syncMode: FunnelMetricSyncMode = input.syncMode ?? 'manual';

  let savedParent: Funnel | null = parentFunnel;
  let savedChild: Funnel = childFunnel;

  if (input.ownerEntityType === 'company') {
    const res = await updateCompany(input.ownerEntityId, { childFunnelId: childFunnel.id });
    if (!res) throw new Error('Empresa não encontrada.');
  } else if (input.ownerEntityType === 'brand') {
    const res = await updateBrand(input.ownerEntityId, { childFunnelId: childFunnel.id });
    if (!res) throw new Error('Marca não encontrada.');
  } else if (input.ownerEntityType === 'product') {
    const res = await updateProduct(input.ownerEntityId, { childFunnelId: childFunnel.id });
    if (!res) throw new Error('Produto não encontrado.');
  } else if (parentFunnel && input.ownerEntityType === 'node') {
    const existsNode = parentFunnel.nodes.some((n) => n.id === input.ownerEntityId);
    if (!existsNode) throw new Error('Etapa não encontrada no funil pai.');
    savedParent = await saveFunnel({
      ...parentFunnel,
      nodes: parentFunnel.nodes.map((n) =>
        n.id === input.ownerEntityId
          ? {
              ...n,
              childFunnelId: childFunnel.id,
              childFunnelRelation: relation,
              childFunnelSyncMode: syncMode,
            }
          : n,
      ),
      updatedAt: now,
    });
  } else if (parentFunnel) {
    const linkKey =
      input.ownerEntityType === 'funnel'
        ? `funnel:${childFunnel.id}`
        : `${input.ownerEntityType}:${input.ownerEntityId}`;
    savedParent = await saveFunnel({
      ...parentFunnel,
      subfunnelLinks: {
        ...(parentFunnel.subfunnelLinks ?? {}),
        [linkKey]: childFunnel.id,
      },
      updatedAt: now,
    });
  }

  if (relation === 'owned' && parentFunnel) {
    savedChild = await saveFunnel({
      ...childFunnel,
      parentFunnelId: parentFunnel.id,
      ownerEntityType: input.ownerEntityType,
      ownerEntityId: input.ownerEntityId,
      ownerEntityLabel: input.ownerEntityLabel ?? childFunnel.ownerEntityLabel,
      isSubfunnel: true,
      updatedAt: now,
    });
  }

  return { childFunnel: savedChild, parentFunnel: savedParent };
}

export async function unlinkSubfunnelFromEntity(input: {
  ownerEntityType: FunnelOwnerEntityType;
  ownerEntityId: string;
  parentFunnelId?: string;
}): Promise<{ parentFunnel: Funnel | null; unlinked: boolean }> {
  const now = new Date().toISOString();
  let unlinked = false;
  let parentFunnel: Funnel | null = null;

  if (input.ownerEntityType === 'company') {
    const res = await updateCompany(input.ownerEntityId, { childFunnelId: undefined });
    unlinked = Boolean(res);
  } else if (input.ownerEntityType === 'brand') {
    const res = await updateBrand(input.ownerEntityId, { childFunnelId: undefined });
    unlinked = Boolean(res);
  } else if (input.ownerEntityType === 'product') {
    const res = await updateProduct(input.ownerEntityId, { childFunnelId: undefined });
    unlinked = Boolean(res);
  } else if (input.parentFunnelId) {
    parentFunnel = await getFunnel(input.parentFunnelId);
    if (parentFunnel && input.ownerEntityType === 'node') {
      const targetNode = parentFunnel.nodes.find((n) => n.id === input.ownerEntityId);
      if (targetNode?.childFunnelId) {
        const oldChildId = targetNode.childFunnelId;
        parentFunnel = await saveFunnel({
          ...parentFunnel,
          nodes: parentFunnel.nodes.map((n) =>
            n.id === input.ownerEntityId
              ? {
                  ...n,
                  childFunnelId: undefined,
                  childFunnelRelation: undefined,
                  childFunnelSyncMode: undefined,
                }
              : n,
          ),
          updatedAt: now,
        });
        const oldChild = await getFunnel(oldChildId);
        if (oldChild && oldChild.parentFunnelId === parentFunnel.id) {
          await saveFunnel({
            ...oldChild,
            parentFunnelId: undefined,
            isSubfunnel: false,
          });
        }
        unlinked = true;
      }
    } else if (parentFunnel) {
      const directKey = `${input.ownerEntityType}:${input.ownerEntityId}`;
      const existingLinks = parentFunnel.subfunnelLinks ?? {};
      const matchingKey =
        directKey in existingLinks
          ? directKey
          : input.ownerEntityType === 'funnel'
            ? Object.keys(existingLinks).find((k) => existingLinks[k] === input.ownerEntityId)
            : undefined;
      if (matchingKey) {
        const oldChildId = existingLinks[matchingKey];
        const nextLinks = { ...existingLinks };
        delete nextLinks[matchingKey];
        parentFunnel = await saveFunnel({
          ...parentFunnel,
          subfunnelLinks: nextLinks,
          updatedAt: now,
        });
        if (oldChildId) {
          const oldChild = await getFunnel(oldChildId);
          if (oldChild && oldChild.parentFunnelId === parentFunnel.id) {
            await saveFunnel({
              ...oldChild,
              parentFunnelId: undefined,
              isSubfunnel: false,
            });
          }
        }
        unlinked = true;
      }
    }
  }

  return { parentFunnel, unlinked };
}

export async function syncNodeRollupFromChild(
  parentFunnelId: string,
  nodeId: string,
): Promise<{ funnel: Funnel; rollup: ReturnType<typeof computeChildFunnelRollup> }> {
  const parent = await getFunnel(parentFunnelId);
  if (!parent) throw new Error('Funil pai não encontrado.');
  const node = parent.nodes.find((n) => n.id === nodeId);
  if (!node || !node.childFunnelId) throw new Error('Esta etapa não possui subfunil vinculado.');
  const child = await getFunnel(node.childFunnelId);
  if (!child) throw new Error('Subfunil vinculado não encontrado.');

  const rollup = computeChildFunnelRollup(child);
  const updatedParent = await saveFunnel({
    ...parent,
    nodes: parent.nodes.map((n) =>
      n.id === nodeId
        ? {
            ...n,
            metrics: {
              ...n.metrics,
              visitors: rollup.visitors > 0 ? rollup.visitors : n.metrics.visitors,
              conversions: rollup.conversions > 0 ? rollup.conversions : n.metrics.conversions,
              conversionRate: rollup.conversionRate > 0 ? rollup.conversionRate : n.metrics.conversionRate,
              cost: rollup.cost > 0 ? rollup.cost : n.metrics.cost,
              revenue: rollup.revenue > 0 ? rollup.revenue : n.metrics.revenue,
              avgTicket: rollup.avgTicket > 0 ? rollup.avgTicket : n.metrics.avgTicket,
            },
            childFunnelSyncMode: 'rollup',
          }
        : n,
    ),
    updatedAt: new Date().toISOString(),
  });

  return { funnel: updatedParent, rollup };
}

export async function getLayeredJsonForWorkspace(
  activeFunnelId?: string | null,
): Promise<LayeredJsonBundle> {
  const [funnels, catalog] = await Promise.all([listFunnels(), listEnterpriseCatalog()]);
  return buildLayeredJsonBundle(
    funnels,
    catalog.companies,
    catalog.brands,
    catalog.products,
    activeFunnelId ?? funnels[0]?.id ?? null,
  );
}

/**
 * Incrementally feeds a raw JSON payload into the fractal hierarchy:
 * - attach_child: creates a new subfunnel linked to any entity (company/brand/product/funnel/node/zone/etc.)
 * - merge_current: merges nodes/edges/zones into targetFunnelId preserving untouched items + saving snapshot
 * - replace_current: replaces nodes/edges/zones of targetFunnelId preserving parent link + saving snapshot
 */
export async function feedIncrementalJson(input: {
  mode: IncrementalFeedMode;
  targetOwnerType?: FunnelOwnerEntityType;
  targetOwnerId?: string;
  targetOwnerLabel?: string;
  targetFunnelId?: string;
  payload: unknown;
}): Promise<{ funnel: Funnel; parentFunnel: Funnel | null; nestedCreatedCount: number }> {
  if (!input.payload || typeof input.payload !== 'object' || Array.isArray(input.payload)) {
    throw new Error('JSON inválido: esperado um objeto com nodes (e edges/zones opcionais).');
  }

  const obj = input.payload as Record<string, unknown>;
  const rawNodes = Array.isArray(obj.nodes) ? obj.nodes : [];
  const rawEdges = Array.isArray(obj.edges) ? obj.edges : [];
  if (rawNodes.length === 0) {
    throw new Error('O JSON precisa conter ao menos 1 nó em "nodes".');
  }

  const catalogMap = new Map(NODE_CATALOG.map((c) => [c.type, c]));
  const normalizeRawNodesAndEdges = (nodesArr: unknown[], edgesArr: unknown[]) => {
    const normalizedNodes: FunnelNode[] = nodesArr.map((item, idx) => {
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
      const avgTicket =
        n.avgTicket !== undefined || m.avgTicket !== undefined ? Number(n.avgTicket ?? m.avgTicket) : undefined;
      const revenue =
        Number(n.revenue ?? m.revenue ?? (avgTicket && visitors ? visitors * avgTicket : 0)) || 0;
      return {
        id: typeof n.id === 'string' && n.id.trim() ? n.id.trim() : `n-${idx + 1}-${crypto.randomBytes(2).toString('hex')}`,
        type: resolvedType,
        category: resolvedCategory,
        label: typeof n.label === 'string' && n.label.trim() ? n.label.trim() : catalogItem?.label ?? `Etapa ${idx + 1}`,
        subtitle: typeof n.subtitle === 'string' ? n.subtitle : undefined,
        url: typeof n.url === 'string' ? n.url : undefined,
        x: typeof n.x === 'number' ? n.x : 0,
        y: typeof n.y === 'number' ? n.y : 0,
        metrics: {
          visitors,
          conversions,
          conversionRate,
          cost,
          revenue,
          avgTicket,
          openRate: m.openRate !== undefined || n.openRate !== undefined ? Number(n.openRate ?? m.openRate) : undefined,
          clickRate: m.clickRate !== undefined || n.clickRate !== undefined ? Number(n.clickRate ?? m.clickRate) : undefined,
        },
        opsRules: n.opsRules && typeof n.opsRules === 'object' ? (n.opsRules as NodeOpsRules) : undefined,
        productId: typeof n.productId === 'string' ? n.productId : undefined,
        subflow: n.subflow && typeof n.subflow === 'object' ? (n.subflow as NodeSubflow) : undefined,
      };
    });

    const nodeIds = new Set(normalizedNodes.map((n) => n.id));
    const normalizedEdges: FunnelEdge[] = edgesArr
      .map((item, idx) => {
        const e = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const source = typeof e.source === 'string' ? e.source : '';
        const target = typeof e.target === 'string' ? e.target : '';
        if (!source || !target || !nodeIds.has(source) || !nodeIds.has(target)) return null;
        return {
          id: typeof e.id === 'string' && e.id.trim() ? e.id.trim() : `e-${idx + 1}-${crypto.randomBytes(2).toString('hex')}`,
          source,
          target,
          label: typeof e.label === 'string' ? e.label : undefined,
          conversionRate: Number(e.conversionRate ?? 100) || 0,
          volume: Number(e.volume ?? 0) || 0,
          edgeKind: (e.edgeKind as EdgeKind | undefined) ?? undefined,
        };
      })
      .filter(Boolean) as FunnelEdge[];

    const normalizedZones: FunnelZone[] | undefined = Array.isArray(obj.zones)
      ? (obj.zones as FunnelZone[])
      : undefined;

    return { normalizedNodes, normalizedEdges, normalizedZones };
  };

  let nestedCreatedCount = 0;
  const attachNestedRecursive = async (
    ownerFunnelId: string,
    sourceRawNodes: unknown[],
    createdNodes: FunnelNode[],
  ) => {
    for (let i = 0; i < sourceRawNodes.length; i += 1) {
      const rawItem = sourceRawNodes[i];
      const createdNode = createdNodes[i];
      if (!rawItem || typeof rawItem !== 'object' || !createdNode) continue;
      const r = rawItem as Record<string, unknown>;
      const nested =
        (r.expandedChildFunnel && typeof r.expandedChildFunnel === 'object'
          ? (r.expandedChildFunnel as Record<string, unknown>)
          : null) ||
        (r.childFunnel && typeof r.childFunnel === 'object'
          ? (r.childFunnel as Record<string, unknown>)
          : null);
      if (nested && Array.isArray(nested.nodes) && nested.nodes.length > 0) {
        const inner = normalizeRawNodesAndEdges(
          nested.nodes,
          Array.isArray(nested.edges) ? nested.edges : [],
        );
        const res = await createSubfunnelForEntity({
          name: typeof nested.name === 'string' ? nested.name : `Subfunil · ${createdNode.label}`,
          description: typeof nested.description === 'string' ? nested.description : undefined,
          ownerEntityType: 'node',
          ownerEntityId: createdNode.id,
          ownerEntityLabel: createdNode.label,
          parentFunnelId: ownerFunnelId,
          nodes: inner.normalizedNodes,
          edges: inner.normalizedEdges,
          zones: inner.normalizedZones,
        });
        nestedCreatedCount += 1;
        await attachNestedRecursive(res.childFunnel.id, nested.nodes, res.childFunnel.nodes);
      }
    }
  };

  const { normalizedNodes, normalizedEdges, normalizedZones } = normalizeRawNodesAndEdges(rawNodes, rawEdges);

  if (input.mode === 'attach_child') {
    const ownerType: FunnelOwnerEntityType = input.targetOwnerType ?? 'funnel';
    const ownerId = input.targetOwnerId ?? input.targetFunnelId ?? '';
    const ownerLabel = input.targetOwnerLabel || (typeof obj.name === 'string' ? obj.name : 'Camada');
    const created = await createSubfunnelForEntity({
      name: typeof obj.name === 'string' ? obj.name : `Subfunil · ${ownerLabel}`,
      description: typeof obj.description === 'string' ? obj.description : undefined,
      category: typeof obj.category === 'string' ? (obj.category as FunnelCategory) : undefined,
      ownerEntityType: ownerType,
      ownerEntityId: ownerId,
      ownerEntityLabel: ownerLabel,
      parentFunnelId: input.targetFunnelId,
      nodes: normalizedNodes,
      edges: normalizedEdges,
      zones: normalizedZones,
    });
    await attachNestedRecursive(created.childFunnel.id, rawNodes, created.childFunnel.nodes);
    const refreshed = (await getFunnel(created.childFunnel.id)) ?? created.childFunnel;
    const refreshedParent = created.parentFunnel ? await getFunnel(created.parentFunnel.id) : null;
    return { funnel: refreshed, parentFunnel: refreshedParent, nestedCreatedCount };
  }

  // merge_current or replace_current
  if (!input.targetFunnelId) {
    throw new Error('Selecione o funil de destino para mesclar ou substituir a camada.');
  }
  const existing = await getFunnel(input.targetFunnelId);
  if (!existing) throw new Error('Funil de destino não encontrado.');

  const withSnapshot = appendVersionSnapshotToFunnel(existing, {
    label: input.mode === 'merge_current' ? 'Antes de mesclar JSON' : 'Antes de substituir camada JSON',
    source: 'import_json',
    summary: `Snapshot automático antes de alimentar JSON (${input.mode}).`,
  });

  if (input.mode === 'merge_current') {
    const mergedNodes = mergeNodesSafe(withSnapshot.nodes, normalizedNodes);
    const mergedEdges = mergeEdgesUnique(withSnapshot.edges, normalizedEdges);
    const mergedZones = normalizedZones
      ? [...(withSnapshot.zones ?? []), ...normalizedZones.filter((z) => !(withSnapshot.zones ?? []).some((ez) => ez.id === z.id))]
      : withSnapshot.zones;
    withSnapshot.nodes = mergedNodes;
    withSnapshot.edges = mergedEdges;
    withSnapshot.zones = mergedZones;
  } else {
    withSnapshot.nodes = autoLayoutFunnel(normalizedNodes, normalizedEdges);
    withSnapshot.edges = normalizedEdges;
    withSnapshot.zones = normalizedZones ?? withSnapshot.zones;
  }

  const saved = await saveFunnel(withSnapshot);
  await attachNestedRecursive(saved.id, rawNodes, normalizedNodes);
  const refreshed = (await getFunnel(saved.id)) ?? saved;
  return { funnel: refreshed, parentFunnel: null, nestedCreatedCount };
}

export interface EcosystemStoreSnapshot {
  companies: CompanyRecord[];
  brands: BrandRecord[];
  products: ProductRecord[];
  funnels: Funnel[];
}

export async function exportEcosystemSnapshotData(): Promise<EcosystemStoreSnapshot> {
  const [catalog, funnels] = await Promise.all([listEnterpriseCatalog(), listFunnels()]);
  return {
    companies: catalog.companies,
    brands: catalog.brands,
    products: catalog.products,
    funnels: funnels.map((f) => ({
      ...f,
      // Never embed PII leads/events inside portable ZIP/snapshot files
      leads: [],
      recentEvents: [],
    })),
  };
}

export async function restoreEcosystemSnapshotData(snapshot: EcosystemStoreSnapshot): Promise<void> {
  const prisma = getPrisma();
  if (prisma) {
    // Upsert restored structure without deleting live leads/events
    for (const c of snapshot.companies) {
      await prisma.company.upsert({
        where: { id: c.id },
        update: {
          name: c.name,
          segment: c.segment ?? null,
          cnpj: c.cnpj ?? null,
          website: c.website ?? null,
          color: c.color ?? null,
          ownerRoster: (c.ownerRoster ?? null) as unknown as object,
        },
        create: {
          id: c.id,
          name: c.name,
          segment: c.segment ?? null,
          cnpj: c.cnpj ?? null,
          website: c.website ?? null,
          color: c.color ?? null,
          ownerRoster: (c.ownerRoster ?? null) as unknown as object,
          createdAt: new Date(c.createdAt || Date.now()),
          updatedAt: new Date(),
        },
      });
    }
    for (const b of snapshot.brands) {
      await prisma.brand.upsert({
        where: { id: b.id },
        update: {
          companyId: b.companyId,
          name: b.name,
          positioning: b.positioning ?? null,
          toneOfVoice: b.toneOfVoice ?? null,
          website: b.website ?? null,
          ownerRoster: (b.ownerRoster ?? null) as unknown as object,
          playbooks: (b.playbooks ?? null) as unknown as object,
        },
        create: {
          id: b.id,
          companyId: b.companyId,
          name: b.name,
          positioning: b.positioning ?? null,
          toneOfVoice: b.toneOfVoice ?? null,
          website: b.website ?? null,
          ownerRoster: (b.ownerRoster ?? null) as unknown as object,
          playbooks: (b.playbooks ?? null) as unknown as object,
          createdAt: new Date(b.createdAt || Date.now()),
          updatedAt: new Date(),
        },
      });
    }
    for (const p of snapshot.products) {
      await prisma.product.upsert({
        where: { id: p.id },
        update: {
          companyId: p.companyId,
          brandId: p.brandId,
          name: p.name,
          role: p.role,
          avgTicket: p.avgTicket,
          unitCost: p.unitCost ?? null,
          platform: p.platform ?? null,
          checkoutUrl: p.checkoutUrl ?? null,
          description: p.description ?? null,
          status: p.status,
        },
        create: {
          id: p.id,
          companyId: p.companyId,
          brandId: p.brandId,
          name: p.name,
          role: p.role,
          avgTicket: p.avgTicket,
          unitCost: p.unitCost ?? null,
          platform: p.platform ?? null,
          checkoutUrl: p.checkoutUrl ?? null,
          description: p.description ?? null,
          status: p.status,
          createdAt: new Date(p.createdAt || Date.now()),
          updatedAt: new Date(),
        },
      });
    }
    for (const f of snapshot.funnels) {
      const existing = await getFunnel(f.id);
      await saveFunnel({
        ...f,
        leads: existing?.leads ?? [],
        recentEvents: existing?.recentEvents ?? [],
      });
    }
    return;
  }

  const store = readFileStore();
  const liveByFunnelId = new Map(
    store.funnels.map((f) => [f.id, { leads: f.leads ?? [], recentEvents: f.recentEvents ?? [] }]),
  );
  const restoredIds = new Set(snapshot.funnels.map((f) => f.id));
  const preservedFunnels = store.funnels.filter((f) => !restoredIds.has(f.id));
  store.companies = snapshot.companies;
  store.brands = snapshot.brands;
  store.products = snapshot.products;
  // Rule of gold: restore structure while preserving live leads/events and never wiping extra funnels created later
  store.funnels = [
    ...snapshot.funnels.map((f) => {
      const live = liveByFunnelId.get(f.id);
      return {
        ...f,
        leads: live?.leads ?? [],
        recentEvents: live?.recentEvents ?? [],
      };
    }),
    ...preservedFunnels,
  ];
  writeFileStore(store);
}




