import type { Funnel, FunnelEdge, FunnelNode, FunnelPublishedSnapshot } from './types.ts';

export interface NodeDiffChange {
  field: string;
  before: string;
  after: string;
}

export interface FunnelNodeDiffEntry {
  nodeId: string;
  label: string;
  changes: NodeDiffChange[];
}

export interface FunnelSnapshotDiff {
  hasPublished: boolean;
  publishedVersionLabel?: string;
  publishedAt?: string;
  addedNodes: FunnelNode[];
  removedNodes: FunnelNode[];
  modifiedNodes: FunnelNodeDiffEntry[];
  addedEdges: FunnelEdge[];
  removedEdges: FunnelEdge[];
  totalChanges: number;
}

function stableSpecSummary(spec?: Record<string, string | number | boolean>): string {
  if (!spec) return '';
  return JSON.stringify(
    Object.keys(spec)
      .sort()
      .reduce<Record<string, string | number | boolean>>((acc, k) => {
        acc[k] = spec[k];
        return acc;
      }, {}),
  );
}

function compareNodes(prev: FunnelNode, next: FunnelNode): NodeDiffChange[] {
  const changes: NodeDiffChange[] = [];
  if (prev.label !== next.label) {
    changes.push({ field: 'Título', before: prev.label, after: next.label });
  }
  if ((prev.url ?? '') !== (next.url ?? '')) {
    changes.push({ field: 'URL', before: prev.url ?? '—', after: next.url ?? '—' });
  }
  if ((prev.metrics?.visitors ?? 0) !== (next.metrics?.visitors ?? 0)) {
    changes.push({
      field: 'Volume',
      before: String(prev.metrics?.visitors ?? 0),
      after: String(next.metrics?.visitors ?? 0),
    });
  }
  if ((prev.metrics?.conversionRate ?? 0) !== (next.metrics?.conversionRate ?? 0)) {
    changes.push({
      field: 'Conversão (%)',
      before: `${prev.metrics?.conversionRate ?? 0}%`,
      after: `${next.metrics?.conversionRate ?? 0}%`,
    });
  }
  if ((prev.metrics?.cost ?? 0) !== (next.metrics?.cost ?? 0)) {
    changes.push({
      field: 'Custo',
      before: String(prev.metrics?.cost ?? 0),
      after: String(next.metrics?.cost ?? 0),
    });
  }
  if ((prev.metrics?.revenue ?? 0) !== (next.metrics?.revenue ?? 0)) {
    changes.push({
      field: 'Receita',
      before: String(prev.metrics?.revenue ?? 0),
      after: String(next.metrics?.revenue ?? 0),
    });
  }
  if ((prev.productId ?? '') !== (next.productId ?? '')) {
    changes.push({ field: 'Produto', before: prev.productId ?? '—', after: next.productId ?? '—' });
  }
  if ((prev.childFunnelId ?? '') !== (next.childFunnelId ?? '')) {
    changes.push({
      field: 'Subfunil',
      before: prev.childFunnelId ? 'Vinculado' : '—',
      after: next.childFunnelId ? 'Vinculado' : '—',
    });
  }
  if (stableSpecSummary(prev.nodeSpec) !== stableSpecSummary(next.nodeSpec)) {
    changes.push({ field: 'Campos do card', before: 'Alterado', after: 'Atualizado' });
  }
  if ((prev.whatsappConfig?.exactMessage ?? '') !== (next.whatsappConfig?.exactMessage ?? '')) {
    changes.push({ field: 'Mensagem', before: 'Alterada', after: 'Atualizada' });
  }
  return changes;
}

export function computeFunnelSnapshotDiff(
  current: Pick<Funnel, 'nodes' | 'edges' | 'publishedSnapshot'>,
  overrideSnapshot?: FunnelPublishedSnapshot | null,
): FunnelSnapshotDiff {
  const snap = overrideSnapshot ?? current.publishedSnapshot ?? null;
  if (!snap) {
    return {
      hasPublished: false,
      addedNodes: [],
      removedNodes: [],
      modifiedNodes: [],
      addedEdges: [],
      removedEdges: [],
      totalChanges: 0,
    };
  }

  const prevNodes = new Map((snap.nodes ?? []).map((n) => [n.id, n]));
  const nextNodes = new Map((current.nodes ?? []).map((n) => [n.id, n]));

  const addedNodes: FunnelNode[] = [];
  const removedNodes: FunnelNode[] = [];
  const modifiedNodes: FunnelNodeDiffEntry[] = [];

  for (const node of current.nodes ?? []) {
    const prev = prevNodes.get(node.id);
    if (!prev) {
      addedNodes.push(node);
    } else {
      const changes = compareNodes(prev, node);
      if (changes.length > 0) {
        modifiedNodes.push({ nodeId: node.id, label: node.label, changes });
      }
    }
  }

  for (const prev of snap.nodes ?? []) {
    if (!nextNodes.has(prev.id)) {
      removedNodes.push(prev);
    }
  }

  const edgeKey = (e: FunnelEdge) => `${e.source}->${e.target}:${e.sourcePort ?? ''}:${e.targetPort ?? ''}`;
  const prevEdgeKeys = new Set((snap.edges ?? []).map(edgeKey));
  const nextEdgeKeys = new Set((current.edges ?? []).map(edgeKey));

  const addedEdges = (current.edges ?? []).filter((e) => !prevEdgeKeys.has(edgeKey(e)));
  const removedEdges = (snap.edges ?? []).filter((e) => !nextEdgeKeys.has(edgeKey(e)));

  return {
    hasPublished: true,
    publishedVersionLabel: snap.label,
    publishedAt: snap.publishedAt,
    addedNodes,
    removedNodes,
    modifiedNodes,
    addedEdges,
    removedEdges,
    totalChanges:
      addedNodes.length +
      removedNodes.length +
      modifiedNodes.length +
      addedEdges.length +
      removedEdges.length,
  };
}
