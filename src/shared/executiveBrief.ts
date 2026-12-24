import type {
  Funnel,
  FunnelAssetRecord,
  FunnelExecutiveBrief,
  FunnelNode,
  NodeConfidenceLevel,
} from './types.ts';
import type { PublicShareAssetMeta, ShareReviewEntry } from './shareTypes.ts';

export interface ExecutiveConfidenceCounts {
  fact: number;
  estimate: number;
  hypothesis: number;
  pending: number;
  unset: number;
  total: number;
}

export interface ExecutivePendingItem {
  funnelId: string;
  funnelName: string;
  nodeId: string;
  nodeLabel: string;
  reason: 'pending_status' | 'missing_evidence';
  note?: string;
}

export interface ExecutiveVisualProofItem {
  funnelId: string;
  funnelName: string;
  nodeId: string;
  nodeLabel: string;
  assetId: string;
  assetLabel: string;
  kind: FunnelAssetRecord['kind'];
  inlineSafe: boolean;
}

export interface ExecutiveOverviewData {
  hasRealData: boolean;
  totals: {
    visitors: number;
    conversions: number;
    revenue: number;
    cost: number;
    netProfit: number;
    roas: number;
  };
  confidence: ExecutiveConfidenceCounts;
  pendingEvidence: ExecutivePendingItem[];
  visualProofs: ExecutiveVisualProofItem[];
  unresolvedReviews: Array<Omit<ShareReviewEntry, 'shareId'>>;
  approvedReviewsCount: number;
  nodesCount: number;
  subfunnelsCount: number;
}

export function createEmptyExecutiveBrief(): FunnelExecutiveBrief {
  return {
    projectStatus: 'diagnostico',
    headline: '',
    findings: [],
    risks: [],
    priorities: [],
    missingInputs: [],
    updatedAt: new Date().toISOString(),
  };
}

export function computeNodeConfidenceCounts(nodes: FunnelNode[]): ExecutiveConfidenceCounts {
  const counts: ExecutiveConfidenceCounts = {
    fact: 0,
    estimate: 0,
    hypothesis: 0,
    pending: 0,
    unset: 0,
    total: nodes.length,
  };
  for (const n of nodes) {
    if (n.confidence === 'fact') counts.fact += 1;
    else if (n.confidence === 'estimate') counts.estimate += 1;
    else if (n.confidence === 'hypothesis') counts.hypothesis += 1;
    else if (n.confidence === 'pending') counts.pending += 1;
    else counts.unset += 1;
  }
  return counts;
}

export function nodeMatchesConfidenceFilter(
  node: Pick<FunnelNode, 'confidence'>,
  filter: 'all' | NodeConfidenceLevel,
): boolean {
  if (filter === 'all') return true;
  return node.confidence === filter;
}

export function computeExecutiveOverview(params: {
  rootFunnel: Funnel;
  scopeFunnels?: Funnel[];
  assetsByFunnelId?: Record<string, Array<Pick<PublicShareAssetMeta, 'id' | 'funnelId' | 'nodeId' | 'kind' | 'label' | 'isCover' | 'inlineSafe'>>>;
  reviews?: Array<Omit<ShareReviewEntry, 'shareId'>>;
}): ExecutiveOverviewData {
  const { rootFunnel, scopeFunnels, assetsByFunnelId = {}, reviews = [] } = params;
  const funnels = scopeFunnels && scopeFunnels.length > 0 ? scopeFunnels : [rootFunnel];

  const allNodes: FunnelNode[] = [];
  let visitors = 0;
  let conversions = 0;
  let revenue = 0;
  let cost = 0;

  const pendingEvidence: ExecutivePendingItem[] = [];
  const visualProofs: ExecutiveVisualProofItem[] = [];

  for (const funnel of funnels) {
    const nodes = funnel.nodes ?? [];
    const edges = funnel.edges ?? [];
    allNodes.push(...nodes);

    const entryNodes = nodes.filter((n) => !edges.some((e) => e.target === n.id));
    if (entryNodes.length > 0) {
      visitors += entryNodes.reduce((sum, n) => sum + (n.metrics?.visitors ?? 0), 0);
    } else {
      visitors += nodes.reduce((max, n) => Math.max(max, n.metrics?.visitors ?? 0), 0);
    }

    revenue += nodes.reduce((sum, n) => sum + (n.metrics?.revenue ?? 0), 0);
    cost += nodes.reduce((sum, n) => sum + (n.metrics?.cost ?? 0), 0);
    conversions += nodes
      .filter((n) => (n.metrics?.revenue ?? 0) > 0)
      .reduce((sum, n) => sum + (n.metrics?.conversions ?? 0), 0);

    const funnelAssets = assetsByFunnelId[funnel.id] ?? [];
    const assetNodeIds = new Set(funnelAssets.map((a) => a.nodeId).filter(Boolean));

    for (const node of nodes) {
      if (node.confidence === 'pending') {
        pendingEvidence.push({
          funnelId: funnel.id,
          funnelName: funnel.name,
          nodeId: node.id,
          nodeLabel: node.label,
          reason: 'pending_status',
          note: node.confidenceNote,
        });
      } else if (node.confidence === 'fact' && funnelAssets.length > 0 && !assetNodeIds.has(node.id)) {
        // Keep facts without attached evidence softly noted only when the funnel uses asset attachments
      }

      const nodeAssets = funnelAssets.filter((a) => a.nodeId === node.id);
      const preferred =
        (node.coverAssetId ? nodeAssets.find((a) => a.id === node.coverAssetId) : undefined) ??
        nodeAssets.find((a) => a.isCover) ??
        nodeAssets.find((a) => a.kind === 'image' && a.inlineSafe) ??
        nodeAssets[0];

      if (preferred && (preferred.kind === 'image' || preferred.kind === 'video')) {
        visualProofs.push({
          funnelId: funnel.id,
          funnelName: funnel.name,
          nodeId: node.id,
          nodeLabel: node.label,
          assetId: preferred.id,
          assetLabel: preferred.label || node.label,
          kind: preferred.kind,
          inlineSafe: preferred.inlineSafe,
        });
      }
    }
  }

  const hasRealData = visitors > 0 || revenue > 0 || cost > 0;
  const netProfit = revenue - cost;
  const roas = cost > 0 ? revenue / cost : 0;

  const unresolvedReviews = reviews.filter((r) => !r.resolved && r.kind !== 'approved');
  const approvedReviewsCount = reviews.filter((r) => r.kind === 'approved').length;

  return {
    hasRealData,
    totals: {
      visitors,
      conversions,
      revenue,
      cost,
      netProfit,
      roas,
    },
    confidence: computeNodeConfidenceCounts(allNodes),
    pendingEvidence,
    visualProofs: visualProofs.slice(0, 12),
    unresolvedReviews,
    approvedReviewsCount,
    nodesCount: allNodes.length,
    subfunnelsCount: Math.max(0, funnels.length - 1),
  };
}
