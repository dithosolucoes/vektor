import { computeFunnelKPIs } from './funnelMath.ts';
import type {
  BrandRecord,
  CompanyRecord,
  Funnel,
  FunnelEdge,
  FunnelInterfacePort,
  FunnelNode,
  FunnelOwnerEntityType,
  ProductRecord,
} from './types.ts';

export interface FunnelAncestorStep {
  id: string;
  name: string;
  kind: 'company' | 'brand' | 'product' | 'funnel';
  ownerEntityType?: FunnelOwnerEntityType;
  ownerEntityLabel?: string;
}

export interface FunnelRollupSummary {
  visitors: number;
  conversions: number;
  conversionRate: number;
  cost: number;
  revenue: number;
  avgTicket: number;
  roas: number;
  nodesCount: number;
  inPorts: FunnelInterfacePort[];
  outPorts: FunnelInterfacePort[];
}

export interface FunnelTreeNode {
  funnel: Funnel;
  depth: number;
  ownerLabel: string;
  children: FunnelTreeNode[];
  rollup: FunnelRollupSummary;
  hasLegacySubflows: number;
  totalDescendants: number;
}

export interface LayeredJsonBundle {
  macro: Record<string, unknown>;
  parent: Record<string, unknown> | null;
  current: Record<string, unknown>;
  expanded: Record<string, unknown>;
  stats: {
    totalFunnels: number;
    rootFunnels: number;
    subfunnels: number;
    maxDepth: number;
    currentDepth: number;
    directChildren: number;
  };
}

export type IncrementalFeedMode = 'attach_child' | 'merge_current' | 'replace_current';

export interface IncrementalJsonPreview {
  valid: boolean;
  error?: string;
  mode: IncrementalFeedMode;
  incomingName: string;
  incomingNodesCount: number;
  incomingEdgesCount: number;
  incomingZonesCount: number;
  nestedSubfunnelsCount: number;
  warnings: string[];
  summaryLines: string[];
  targetLabel: string;
  wouldLoop: boolean;
}

/**
 * Collects all direct child funnel IDs referenced by a given funnel
 * (via parentFunnelId, node.childFunnelId, or funnel.subfunnelLinks).
 */
export function getDirectChildFunnelIds(funnel: Funnel, allFunnels: Funnel[]): string[] {
  const ids = new Set<string>();
  for (const n of funnel.nodes ?? []) {
    if (n.childFunnelId) ids.add(n.childFunnelId);
  }
  if (funnel.subfunnelLinks) {
    for (const cid of Object.values(funnel.subfunnelLinks)) {
      if (cid) ids.add(cid);
    }
  }
  for (const f of allFunnels) {
    if (f.parentFunnelId === funnel.id) {
      ids.add(f.id);
    }
  }
  ids.delete(funnel.id);
  return Array.from(ids);
}

/**
 * Checks whether attaching `candidateChildId` inside `parentFunnelId` would create a cycle.
 * Unlimited depth is allowed as long as the graph remains acyclic (DAG/tree).
 */
export function wouldCreateCycle(
  allFunnels: Funnel[],
  parentFunnelId: string,
  candidateChildId: string,
): boolean {
  if (!parentFunnelId || !candidateChildId) return false;
  if (parentFunnelId === candidateChildId) return true;

  const map = new Map(allFunnels.map((f) => [f.id, f]));
  const visited = new Set<string>();
  const stack: string[] = [candidateChildId];

  while (stack.length > 0) {
    const currId = stack.pop()!;
    if (currId === parentFunnelId) return true;
    if (visited.has(currId)) continue;
    visited.add(currId);

    const curr = map.get(currId);
    if (!curr) continue;
    for (const nextId of getDirectChildFunnelIds(curr, allFunnels)) {
      if (!visited.has(nextId)) {
        stack.push(nextId);
      }
    }
  }

  return false;
}

/**
 * Computes depth of a funnel inside the hierarchy (0 = root/macro funnel).
 */
export function computeFunnelDepth(allFunnels: Funnel[], funnelId: string): number {
  const map = new Map(allFunnels.map((f) => [f.id, f]));
  let curr = map.get(funnelId);
  let depth = 0;
  const seen = new Set<string>();

  while (curr?.parentFunnelId && !seen.has(curr.parentFunnelId)) {
    seen.add(curr.id);
    const parent = map.get(curr.parentFunnelId);
    if (!parent) break;
    depth += 1;
    curr = parent;
  }
  return depth;
}

/**
 * Builds the breadcrumb chain from Company -> Brand -> Product -> ... -> Parent Funnels -> Current Funnel.
 */
export function getFunnelAncestors(
  allFunnels: Funnel[],
  funnelId: string,
  companies: CompanyRecord[] = [],
  brands: BrandRecord[] = [],
  products: ProductRecord[] = [],
): FunnelAncestorStep[] {
  const map = new Map(allFunnels.map((f) => [f.id, f]));
  const current = map.get(funnelId);
  if (!current) return [];

  const funnelChain: Funnel[] = [];
  const seen = new Set<string>();
  let cursor: Funnel | undefined = current;

  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    funnelChain.unshift(cursor);
    if (cursor.parentFunnelId) {
      cursor = map.get(cursor.parentFunnelId);
      continue;
    }
    // Check if another funnel references this funnel via a node or subfunnelLinks
    const referencingParent = allFunnels.find(
      (f) =>
        f.id !== cursor!.id &&
        ((f.nodes ?? []).some((n) => n.childFunnelId === cursor!.id) ||
          Object.values(f.subfunnelLinks ?? {}).includes(cursor!.id)),
    );
    cursor = referencingParent;
  }

  const steps: FunnelAncestorStep[] = [];
  const rootFunnel = funnelChain[0];

  if (rootFunnel?.companyId) {
    const comp = companies.find((c) => c.id === rootFunnel.companyId);
    if (comp) {
      steps.push({ id: comp.id, name: comp.name, kind: 'company' });
    }
  }
  if (rootFunnel?.brandId) {
    const brand = brands.find((b) => b.id === rootFunnel.brandId);
    if (brand) {
      steps.push({ id: brand.id, name: brand.name, kind: 'brand' });
    }
  }
  if (current.ownerEntityType === 'product' && current.ownerEntityId) {
    const prod = products.find((p) => p.id === current.ownerEntityId);
    if (prod) {
      steps.push({ id: prod.id, name: prod.name, kind: 'product' });
    }
  }

  for (const f of funnelChain) {
    steps.push({
      id: f.id,
      name: f.name,
      kind: 'funnel',
      ownerEntityType: f.ownerEntityType,
      ownerEntityLabel: f.ownerEntityLabel,
    });
  }

  return steps;
}

/**
 * Computes rolled-up metrics from a child funnel so its parent node can mirror live performance.
 */
export function computeChildFunnelRollup(childFunnel: Funnel): FunnelRollupSummary {
  const k = computeFunnelKPIs(childFunnel);
  const ports = childFunnel.interfacePorts ?? [];
  const inPorts = ports.filter((p) => p.direction === 'in');
  const outPorts = ports.filter((p) => p.direction === 'out');

  const avgTicket =
    k.totalPurchases > 0
      ? Number((k.totalRevenue / k.totalPurchases).toFixed(2))
      : childFunnel.nodes.find((n) => (n.metrics.avgTicket ?? 0) > 0)?.metrics.avgTicket ?? 0;

  return {
    visitors: Math.round(k.totalTraffic),
    conversions: Math.round(k.totalPurchases),
    conversionRate: Number(k.globalConversionRate.toFixed(2)),
    cost: Number(k.totalCost.toFixed(2)),
    revenue: Number(k.totalRevenue.toFixed(2)),
    avgTicket,
    roas: Number(k.roas.toFixed(2)),
    nodesCount: (childFunnel.nodes ?? []).length,
    inPorts,
    outPorts,
  };
}

/**
 * Checks whether a parent node's metrics diverge significantly (>10%) from its linked child funnel.
 */
export function detectNodeRollupDivergence(
  node: FunnelNode,
  childFunnel: Funnel,
): { diverges: boolean; reasons: string[] } {
  const rollup = computeChildFunnelRollup(childFunnel);
  const reasons: string[] = [];

  if (rollup.visitors > 0 && node.metrics.visitors > 0) {
    const diff = Math.abs(node.metrics.visitors - rollup.visitors) / Math.max(node.metrics.visitors, rollup.visitors);
    if (diff > 0.1) {
      reasons.push(`Volume: card ${node.metrics.visitors} vs. subfunil ${rollup.visitors}`);
    }
  }
  if (rollup.conversionRate > 0 && node.metrics.conversionRate > 0) {
    const diff = Math.abs(node.metrics.conversionRate - rollup.conversionRate);
    if (diff > 3) {
      reasons.push(`Conversão: card ${node.metrics.conversionRate}% vs. subfunil ${rollup.conversionRate}%`);
    }
  }
  if (rollup.revenue > 0 && node.metrics.revenue > 0) {
    const diff = Math.abs(node.metrics.revenue - rollup.revenue) / Math.max(node.metrics.revenue, rollup.revenue);
    if (diff > 0.1) {
      reasons.push(`Receita: card R$ ${Math.round(node.metrics.revenue)} vs. subfunil R$ ${Math.round(rollup.revenue)}`);
    }
  }

  return { diverges: reasons.length > 0, reasons };
}

/**
 * Builds recursive funnel tree starting from root funnels (no parent or missing parent).
 */
export function buildFunnelTree(allFunnels: Funnel[]): {
  roots: FunnelTreeNode[];
  maxDepth: number;
  subfunnelsCount: number;
} {
  const byId = new Map(allFunnels.map((f) => [f.id, f]));
  const childIdsSet = new Set<string>();
  let subfunnelsCount = 0;

  for (const f of allFunnels) {
    if (f.parentFunnelId && byId.has(f.parentFunnelId)) {
      childIdsSet.add(f.id);
    }
    if (f.isSubfunnel || (f.parentFunnelId && byId.has(f.parentFunnelId))) {
      subfunnelsCount += 1;
    }
    for (const n of f.nodes ?? []) {
      if (n.childFunnelId && byId.has(n.childFunnelId) && n.childFunnelId !== f.id) {
        childIdsSet.add(n.childFunnelId);
      }
    }
  }

  let maxDepth = 0;
  const buildNode = (funnel: Funnel, depth: number, visited: Set<string>): FunnelTreeNode => {
    if (depth > maxDepth) maxDepth = depth;
    const nextVisited = new Set(visited);
    nextVisited.add(funnel.id);

    const directIds = getDirectChildFunnelIds(funnel, allFunnels).filter(
      (cid) => byId.has(cid) && !nextVisited.has(cid),
    );
    const children = directIds.map((cid) => buildNode(byId.get(cid)!, depth + 1, nextVisited));
    const totalDescendants = children.reduce((acc, ch) => acc + 1 + ch.totalDescendants, 0);
    const hasLegacySubflows = (funnel.nodes ?? []).filter(
      (n) => !n.childFunnelId && (n.subflow?.nodes?.length ?? 0) > 0,
    ).length;

    return {
      funnel,
      depth,
      ownerLabel: funnel.ownerEntityLabel || (depth === 0 ? 'Funil Principal' : 'Camada Interna'),
      children,
      rollup: computeChildFunnelRollup(funnel),
      hasLegacySubflows,
      totalDescendants,
    };
  };

  const rootFunnels = allFunnels.filter((f) => !childIdsSet.has(f.id));
  const roots = rootFunnels.map((f) => buildNode(f, 0, new Set()));

  return { roots, maxDepth, subfunnelsCount };
}

function summarizeFunnelLight(funnel: Funnel, allFunnels: Funnel[]) {
  const k = computeFunnelKPIs(funnel);
  return {
    id: funnel.id,
    name: funnel.name,
    category: funnel.category,
    status: funnel.status,
    mode: funnel.mode,
    companyId: funnel.companyId ?? null,
    brandId: funnel.brandId ?? null,
    parentFunnelId: funnel.parentFunnelId ?? null,
    ownerEntityType: funnel.ownerEntityType ?? 'funnel',
    ownerEntityId: funnel.ownerEntityId ?? null,
    ownerEntityLabel: funnel.ownerEntityLabel ?? null,
    isSubfunnel: Boolean(funnel.isSubfunnel || funnel.parentFunnelId),
    nodesCount: funnel.nodes.length,
    edgesCount: funnel.edges.length,
    childFunnelIds: getDirectChildFunnelIds(funnel, allFunnels),
    kpis: {
      traffic: Math.round(k.totalTraffic),
      purchases: Math.round(k.totalPurchases),
      conversionRate: Number(k.globalConversionRate.toFixed(2)),
      cost: Number(k.totalCost.toFixed(2)),
      revenue: Number(k.totalRevenue.toFixed(2)),
      roas: Number(k.roas.toFixed(2)),
    },
  };
}

function serializeFunnelLayer(funnel: Funnel, allFunnels: Funnel[], expandChildren: boolean, visited = new Set<string>()): Record<string, unknown> {
  const nextVisited = new Set(visited);
  nextVisited.add(funnel.id);
  const byId = new Map(allFunnels.map((f) => [f.id, f]));

  const nodes = (funnel.nodes ?? []).map((n) => {
    const base: Record<string, unknown> = { ...n };
    if (expandChildren && n.childFunnelId && byId.has(n.childFunnelId) && !nextVisited.has(n.childFunnelId)) {
      base.expandedChildFunnel = serializeFunnelLayer(byId.get(n.childFunnelId)!, allFunnels, true, nextVisited);
    }
    return base;
  });

  const extraChildFunnels: Record<string, unknown> = {};
  if (expandChildren) {
    for (const cid of getDirectChildFunnelIds(funnel, allFunnels)) {
      const nodeAlreadyHas = (funnel.nodes ?? []).some((n) => n.childFunnelId === cid);
      if (!nodeAlreadyHas && byId.has(cid) && !nextVisited.has(cid)) {
        extraChildFunnels[cid] = serializeFunnelLayer(byId.get(cid)!, allFunnels, true, nextVisited);
      }
    }
  }

  return {
    id: funnel.id,
    name: funnel.name,
    description: funnel.description,
    category: funnel.category,
    status: funnel.status,
    mode: funnel.mode,
    companyId: funnel.companyId,
    brandId: funnel.brandId,
    parentFunnelId: funnel.parentFunnelId,
    ownerEntityType: funnel.ownerEntityType,
    ownerEntityId: funnel.ownerEntityId,
    ownerEntityLabel: funnel.ownerEntityLabel,
    isSubfunnel: Boolean(funnel.isSubfunnel || funnel.parentFunnelId),
    interfacePorts: funnel.interfacePorts ?? [],
    metricSyncMode: funnel.metricSyncMode ?? 'manual',
    subfunnelLinks: funnel.subfunnelLinks ?? {},
    zones: funnel.zones ?? [],
    ownerRoster: funnel.ownerRoster ?? [],
    nodes,
    edges: funnel.edges ?? [],
    documents: funnel.documents ?? [],
    ...(expandChildren && Object.keys(extraChildFunnels).length > 0
      ? { expandedLinkedSubfunnels: extraChildFunnels }
      : {}),
  };
}

/**
 * Generates the 4 layered JSON views requested:
 * - macro: lightweight tree of companies, brands, products and all funnel references
 * - parent: the immediate parent (mother) funnel, if any
 * - current: the active funnel layer isolated (with lightweight child IDs)
 * - expanded: the active funnel layer with all descendant subfunnels expanded recursively
 */
export function buildLayeredJsonBundle(
  allFunnels: Funnel[],
  companies: CompanyRecord[],
  brands: BrandRecord[],
  products: ProductRecord[],
  activeFunnelId: string | null,
): LayeredJsonBundle {
  const byId = new Map(allFunnels.map((f) => [f.id, f]));
  const active = activeFunnelId ? byId.get(activeFunnelId) ?? allFunnels[0] ?? null : allFunnels[0] ?? null;
  const { roots, maxDepth, subfunnelsCount } = buildFunnelTree(allFunnels);

  const serializeTreeLight = (node: FunnelTreeNode): Record<string, unknown> => ({
    ...summarizeFunnelLight(node.funnel, allFunnels),
    depth: node.depth,
    children: node.children.map(serializeTreeLight),
  });

  const macro: Record<string, unknown> = {
    schemaVersion: 'vektor-fractal-v1',
    exportedAt: new Date().toISOString(),
    mode: 'macro_references',
    companies: companies.map((c) => ({
      id: c.id,
      name: c.name,
      segment: c.segment,
      childFunnelId: c.childFunnelId ?? null,
    })),
    brands: brands.map((b) => ({
      id: b.id,
      companyId: b.companyId,
      name: b.name,
      childFunnelId: b.childFunnelId ?? null,
    })),
    products: products.map((p) => ({
      id: p.id,
      brandId: p.brandId,
      name: p.name,
      role: p.role,
      avgTicket: p.avgTicket,
      childFunnelId: p.childFunnelId ?? null,
    })),
    funnelTree: roots.map(serializeTreeLight),
  };

  let parentFunnel: Funnel | null = null;
  if (active?.parentFunnelId) {
    parentFunnel = byId.get(active.parentFunnelId) ?? null;
  } else if (active) {
    parentFunnel =
      allFunnels.find(
        (f) =>
          f.id !== active.id &&
          ((f.nodes ?? []).some((n) => n.childFunnelId === active.id) ||
            Object.values(f.subfunnelLinks ?? {}).includes(active.id)),
      ) ?? null;
  }

  return {
    macro,
    parent: parentFunnel ? serializeFunnelLayer(parentFunnel, allFunnels, false) : null,
    current: active ? serializeFunnelLayer(active, allFunnels, false) : {},
    expanded: active ? serializeFunnelLayer(active, allFunnels, true) : {},
    stats: {
      totalFunnels: allFunnels.length,
      rootFunnels: roots.length,
      subfunnels: subfunnelsCount,
      maxDepth,
      currentDepth: active ? computeFunnelDepth(allFunnels, active.id) : 0,
      directChildren: active ? getDirectChildFunnelIds(active, allFunnels).length : 0,
    },
  };
}

/**
 * Counts nested childFunnel/subflow definitions inside an arbitrary raw JSON payload.
 */
function countNestedSubfunnelsInJson(rawNodes: unknown[]): number {
  let count = 0;
  for (const item of rawNodes) {
    if (!item || typeof item !== 'object') continue;
    const n = item as Record<string, unknown>;
    if (n.expandedChildFunnel && typeof n.expandedChildFunnel === 'object') {
      count += 1;
      const inner = n.expandedChildFunnel as Record<string, unknown>;
      if (Array.isArray(inner.nodes)) {
        count += countNestedSubfunnelsInJson(inner.nodes);
      }
    } else if (n.childFunnel && typeof n.childFunnel === 'object') {
      count += 1;
    } else if (n.subflow && typeof n.subflow === 'object') {
      const sf = n.subflow as Record<string, unknown>;
      if (Array.isArray(sf.nodes) && sf.nodes.length > 0) count += 1;
    }
  }
  return count;
}

/**
 * Generates a safe preview/diff summary BEFORE incrementally feeding JSON into any layer.
 */
export function previewIncrementalJson(params: {
  allFunnels: Funnel[];
  mode: IncrementalFeedMode;
  targetFunnelId?: string;
  targetLabel: string;
  rawText: string;
}): IncrementalJsonPreview {
  const { allFunnels, mode, targetFunnelId, targetLabel, rawText } = params;
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      valid: false,
      error: 'JSON inválido. Verifique vírgulas, aspas e chaves antes de alimentar.',
      mode,
      incomingName: '',
      incomingNodesCount: 0,
      incomingEdgesCount: 0,
      incomingZonesCount: 0,
      nestedSubfunnelsCount: 0,
      warnings: [],
      summaryLines: [],
      targetLabel,
      wouldLoop: false,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      valid: false,
      error: 'Esperado um objeto JSON com "nodes" (e opcionalmente "name", "edges", "zones").',
      mode,
      incomingName: '',
      incomingNodesCount: 0,
      incomingEdgesCount: 0,
      incomingZonesCount: 0,
      nestedSubfunnelsCount: 0,
      warnings: [],
      summaryLines: [],
      targetLabel,
      wouldLoop: false,
    };
  }

  const obj = parsed as Record<string, unknown>;
  const rawNodes = Array.isArray(obj.nodes) ? obj.nodes : [];
  const rawEdges = Array.isArray(obj.edges) ? obj.edges : [];
  const rawZones = Array.isArray(obj.zones) ? obj.zones : [];
  const incomingName = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'Nova Camada JSON';
  const nestedSubfunnelsCount = countNestedSubfunnelsInJson(rawNodes);
  const warnings: string[] = [];
  const summaryLines: string[] = [];

  if (rawNodes.length === 0) {
    return {
      valid: false,
      error: 'O JSON precisa ter ao menos 1 etapa em "nodes".',
      mode,
      incomingName,
      incomingNodesCount: 0,
      incomingEdgesCount: 0,
      incomingZonesCount: 0,
      nestedSubfunnelsCount: 0,
      warnings,
      summaryLines,
      targetLabel,
      wouldLoop: false,
    };
  }

  const candidateId = typeof obj.id === 'string' ? obj.id : undefined;
  const wouldLoop =
    mode === 'attach_child' && targetFunnelId && candidateId
      ? wouldCreateCycle(allFunnels, targetFunnelId, candidateId)
      : false;

  if (wouldLoop) {
    warnings.push('Ciclo detectado: este JSON aponta para um funil que já é pai deste destino.');
  }

  if (mode === 'attach_child') {
    summaryLines.push(`Cria novo subfunil "${incomingName}" vinculado a ${targetLabel}.`);
    summaryLines.push(`${rawNodes.length} etapa(s), ${rawEdges.length} conexão(ões) e ${rawZones.length} fase(s).`);
    if (targetFunnelId) {
      const nextDepth = computeFunnelDepth(allFunnels, targetFunnelId) + 1;
      summaryLines.push(`Profundidade resultante: nível ${nextDepth}.`);
      if (nextDepth > 4) {
        warnings.push(`Nível profundo (camada ${nextDepth}). Use o breadcrumb no topo para navegar fácil.`);
      }
    }
  } else if (mode === 'merge_current') {
    const existing = targetFunnelId ? allFunnels.find((f) => f.id === targetFunnelId) : undefined;
    const existingNodeIds = new Set((existing?.nodes ?? []).map((n) => n.id));
    let updatedCount = 0;
    let addedCount = 0;
    for (const item of rawNodes) {
      const id = item && typeof item === 'object' ? (item as { id?: string }).id : undefined;
      if (id && existingNodeIds.has(id)) updatedCount += 1;
      else addedCount += 1;
    }
    summaryLines.push(`Mescla dentro de ${targetLabel} sem apagar etapas existentes.`);
    summaryLines.push(`${addedCount} etapa(s) nova(s) · ${updatedCount} etapa(s) atualizada(s).`);
  } else {
    summaryLines.push(`Substitui o conteúdo interno de ${targetLabel} mantendo o vínculo com o pai.`);
    summaryLines.push(`Novo mapa: ${rawNodes.length} etapa(s) e ${rawEdges.length} conexão(ões).`);
    warnings.push('A versão anterior será salva automaticamente no histórico de versões.');
  }

  if (nestedSubfunnelsCount > 0) {
    summaryLines.push(`Detectadas ${nestedSubfunnelsCount} sub-camada(s) aninhada(s) dentro do JSON.`);
  }

  return {
    valid: !wouldLoop,
    error: wouldLoop ? 'Risco de loop infinito detectado entre funil pai e filho.' : undefined,
    mode,
    incomingName,
    incomingNodesCount: rawNodes.length,
    incomingEdgesCount: rawEdges.length,
    incomingZonesCount: rawZones.length,
    nestedSubfunnelsCount,
    warnings,
    summaryLines,
    targetLabel,
    wouldLoop,
  };
}

/**
 * Helper to sanitize edges returned by incremental JSON merges so duplicate IDs do not collide.
 */
export function mergeEdgesUnique(existing: FunnelEdge[], incoming: FunnelEdge[]): FunnelEdge[] {
  const map = new Map<string, FunnelEdge>();
  for (const e of existing) {
    map.set(e.id || `${e.source}->${e.target}`, e);
  }
  for (const e of incoming) {
    const key = e.id || `${e.source}->${e.target}`;
    map.set(key, { ...map.get(key), ...e });
  }
  return Array.from(map.values());
}

/**
 * Helper to merge nodes preserving positions of untouched nodes and offsetting new nodes cleanly.
 */
export function mergeNodesSafe(existing: FunnelNode[], incoming: FunnelNode[]): FunnelNode[] {
  const byId = new Map(existing.map((n) => [n.id, n]));
  const maxX = existing.reduce((m, n) => Math.max(m, n.x), 0);
  let offsetIndex = 0;

  for (const n of incoming) {
    if (byId.has(n.id)) {
      const prev = byId.get(n.id)!;
      byId.set(n.id, {
        ...prev,
        ...n,
        x: n.x !== undefined ? n.x : prev.x,
        y: n.y !== undefined ? n.y : prev.y,
        metrics: { ...prev.metrics, ...n.metrics },
      });
    } else {
      byId.set(n.id, {
        ...n,
        x: n.x || maxX + 360 + (offsetIndex % 3) * 320,
        y: n.y || 80 + Math.floor(offsetIndex / 3) * 260,
      });
      offsetIndex += 1;
    }
  }

  return Array.from(byId.values());
}

export interface InheritedContextSummary {
  company: { id: string; name: string; segment?: string } | null;
  brand: { id: string; name: string; toneOfVoice?: string; positioning?: string } | null;
  product: { id: string; name: string; role: string; avgTicket: number } | null;
  ownerRoster: string[];
  playbooks: Array<{ id: string; title: string; category: string; content: string }>;
  lgpdRules: string[];
  ancestorFunnelNames: string[];
}

/**
 * Resolves inherited Company, Brand, Product, Team/Owners, Playbooks, and LGPD/compliance rules
 * flowing down from ancestor layers into a funnel/subfunnel.
 */
export function computeInheritedContext(
  funnel: Funnel,
  allFunnels: Funnel[],
  companies: CompanyRecord[] = [],
  brands: BrandRecord[] = [],
  products: ProductRecord[] = [],
): InheritedContextSummary {
  const byId = new Map(allFunnels.map((f) => [f.id, f]));
  const chain: Funnel[] = [];
  const seen = new Set<string>();
  let cursor: Funnel | undefined = funnel;

  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    chain.unshift(cursor);
    if (cursor.parentFunnelId) {
      cursor = byId.get(cursor.parentFunnelId);
      continue;
    }
    const refParent = allFunnels.find(
      (f) =>
        f.id !== cursor!.id &&
        ((f.nodes ?? []).some((n) => n.childFunnelId === cursor!.id) ||
          Object.values(f.subfunnelLinks ?? {}).includes(cursor!.id)),
    );
    cursor = refParent;
  }

  const resolvedCompanyId = [...chain].reverse().find((f) => f.companyId)?.companyId;
  const resolvedBrandId = [...chain].reverse().find((f) => f.brandId)?.brandId;
  const resolvedProductId =
    funnel.ownerEntityType === 'product' && funnel.ownerEntityId
      ? funnel.ownerEntityId
      : [...chain].reverse().find((f) => f.ownerEntityType === 'product' && f.ownerEntityId)?.ownerEntityId;

  const comp = resolvedCompanyId ? companies.find((c) => c.id === resolvedCompanyId) ?? null : null;
  const brand = resolvedBrandId ? brands.find((b) => b.id === resolvedBrandId) ?? null : null;
  const prod = resolvedProductId ? products.find((p) => p.id === resolvedProductId) ?? null : null;

  const rosterSet = new Set<string>();
  for (const r of comp?.ownerRoster ?? []) if (r.trim()) rosterSet.add(r.trim());
  for (const r of brand?.ownerRoster ?? []) if (r.trim()) rosterSet.add(r.trim());
  for (const f of chain) {
    for (const r of f.ownerRoster ?? []) if (r.trim()) rosterSet.add(r.trim());
  }

  const playbooks = (brand?.playbooks ?? []).map((pb) => ({
    id: pb.id,
    title: pb.title,
    category: pb.category,
    content: pb.content,
  }));

  const lgpdRulesSet = new Set<string>();
  for (const f of chain) {
    for (const n of f.nodes ?? []) {
      const rules = n.opsRules;
      if (rules?.qaGate?.trim()) lgpdRulesSet.add(`QA/Gate: ${rules.qaGate.trim()}`);
      if (rules?.criteria?.trim()) lgpdRulesSet.add(`Critério: ${rules.criteria.trim()}`);
      for (const item of rules?.checklist ?? []) {
        if (item.trim() && /lgpd|opt|janela|24h|sair|consent|pol[ií]tica/i.test(item)) {
          lgpdRulesSet.add(item.trim());
        }
      }
      if (n.whatsappConfig?.window24hActive) {
        lgpdRulesSet.add('Respeitar janela de 24h Meta / WhatsApp (HSM fora da janela)');
      }
      if (n.type === 'opt_out') {
        lgpdRulesSet.add('Fluxo de opt-out / descadastro (SAIR) ativo na camada mãe');
      }
    }
  }
  if (lgpdRulesSet.size === 0 && playbooks.some((pb) => pb.category === 'disparo')) {
    lgpdRulesSet.add('Seguir regras de disparo, janela 24h e consentimento herdadas da marca');
  }

  const ancestorFunnelNames = chain.filter((f) => f.id !== funnel.id).map((f) => f.name);

  return {
    company: comp ? { id: comp.id, name: comp.name, segment: comp.segment } : null,
    brand: brand
      ? {
          id: brand.id,
          name: brand.name,
          toneOfVoice: brand.toneOfVoice,
          positioning: brand.positioning,
        }
      : null,
    product: prod
      ? {
          id: prod.id,
          name: prod.name,
          role: prod.role,
          avgTicket: prod.avgTicket,
        }
      : null,
    ownerRoster: Array.from(rosterSet),
    playbooks,
    lgpdRules: Array.from(lgpdRulesSet),
    ancestorFunnelNames,
  };
}

export interface DescendantSubfunnelEntry {
  id: string;
  name: string;
  depth: number;
  ownerEntityType?: FunnelOwnerEntityType;
  ownerEntityLabel?: string;
  nodesCount: number;
  edgesCount: number;
  rollup: FunnelRollupSummary;
  funnel: Funnel;
}

/**
 * Recursively flattens all descendant subfunnels below `rootFunnel` (cycle-safe, unlimited depth)
 * for Presentation, PDF, and offline HTML layer expansion.
 */
export function collectDescendantSubfunnels(
  rootFunnel: Funnel,
  allFunnels: Funnel[],
): DescendantSubfunnelEntry[] {
  const byId = new Map(allFunnels.map((f) => [f.id, f]));
  const result: DescendantSubfunnelEntry[] = [];
  const visited = new Set<string>([rootFunnel.id]);

  const walk = (curr: Funnel, depth: number) => {
    const childIds = getDirectChildFunnelIds(curr, allFunnels);
    for (const cid of childIds) {
      if (visited.has(cid)) continue;
      const child = byId.get(cid);
      if (!child) continue;
      visited.add(cid);
      result.push({
        id: child.id,
        name: child.name,
        depth,
        ownerEntityType: child.ownerEntityType,
        ownerEntityLabel: child.ownerEntityLabel,
        nodesCount: (child.nodes ?? []).length,
        edgesCount: (child.edges ?? []).length,
        rollup: computeChildFunnelRollup(child),
        funnel: child,
      });
      walk(child, depth + 1);
    }
  };

  walk(rootFunnel, 1);
  return result;
}

