import { CheckCircle2, ChevronRight, GitBranch, MessageSquare } from 'lucide-react';
import { NODE_CONFIDENCE_LABELS, type Funnel, type FunnelNode, type NodeConfidenceLevel } from '../shared/types.ts';
import type { PublicShareAssetMeta, ShareReviewEntry } from '../shared/shareTypes.ts';
import { getPublicShareAssetUrl } from '../lib/shareLinksApi.ts';
import { formatMoney } from '../shared/presentationReport.ts';

interface ShareMobileListViewProps {
  token: string;
  unlockToken?: string | null;
  funnel: Funnel;
  assets: PublicShareAssetMeta[];
  reviews: Array<Omit<ShareReviewEntry, 'shareId'>>;
  showMetrics: boolean;
  showFinancials: boolean;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  onOpenSubfunnel?: (childFunnelId: string) => void;
  authorizedFunnelIds: Set<string>;
  confidenceFilter?: 'all' | NodeConfidenceLevel;
}

const CATEGORY_LABELS: Record<string, string> = {
  traffic: 'Tráfego',
  page: 'Página',
  action: 'Ação',
  sales: 'Vendas',
  social: 'Social',
  milestone: 'Marco',
};

export function ShareMobileListView({
  token,
  unlockToken,
  funnel,
  assets,
  reviews,
  showMetrics,
  showFinancials,
  selectedNodeId,
  onSelectNode,
  onOpenSubfunnel,
  authorizedFunnelIds,
  confidenceFilter = 'all',
}: ShareMobileListViewProps) {
  const orderedNodes = [...(funnel.nodes ?? [])]
    .filter((n) => (confidenceFilter === 'all' ? true : n.confidence === confidenceFilter))
    .sort((a, b) => {
      const colDiff = Math.round(a.x / 180) - Math.round(b.x / 180);
      if (colDiff !== 0) return colDiff;
      return a.y - b.y;
    });

  const renderNodeRow = (node: FunnelNode, idx: number) => {
    const isSelected = selectedNodeId === node.id;
    const nodeFiles = assets.filter((a) => a.nodeId === node.id);
    const coverMeta =
      (node.coverAssetId ? nodeFiles.find((a) => a.id === node.coverAssetId) : undefined) ??
      nodeFiles.find((a) => a.isCover);
    const nodeReviews = reviews.filter((r) => r.funnelId === funnel.id && r.nodeId === node.id);
    const isApproved = nodeReviews.some((r) => r.kind === 'approved');
    const pendingCount = nodeReviews.filter((r) => r.kind !== 'approved' && !r.resolved).length;
    const hasSubfunnel = Boolean(
      node.childFunnelId && authorizedFunnelIds.has(node.childFunnelId) && onOpenSubfunnel,
    );

    return (
      <div
        key={node.id}
        className={`rounded-xl border bg-white transition-colors overflow-hidden ${
          isSelected ? 'border-slate-900 ring-1 ring-slate-900/15' : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        <button
          type="button"
          onClick={() => onSelectNode(node.id)}
          className="w-full text-left p-3.5 flex items-start gap-3 cursor-pointer"
        >
          {coverMeta && coverMeta.kind === 'image' && coverMeta.inlineSafe ? (
            <img
              src={getPublicShareAssetUrl(token, funnel.id, coverMeta.id, unlockToken)}
              alt={node.label}
              loading="lazy"
              className="w-16 h-16 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-100"
            />
          ) : (
            <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 text-slate-500 font-mono text-xs font-semibold flex items-center justify-center shrink-0">
              {String(idx + 1).padStart(2, '0')}
            </div>
          )}

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-slate-500">
                  <span>{CATEGORY_LABELS[node.category] ?? node.category}</span>
                  {node.confidence && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          node.confidence === 'fact'
                            ? 'text-emerald-700 font-semibold'
                            : node.confidence === 'estimate'
                              ? 'text-blue-700 font-semibold'
                              : node.confidence === 'hypothesis'
                                ? 'text-amber-700 font-semibold'
                                : 'text-slate-600 font-semibold'
                        }
                      >
                        {NODE_CONFIDENCE_LABELS[node.confidence]}
                      </span>
                    </>
                  )}
                </div>
                <div className="text-sm font-semibold text-slate-900 leading-snug">
                  {node.label}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
            </div>

            {showMetrics && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-slate-600 tabular-nums pt-0.5">
                <span>Vol: {(node.metrics?.visitors ?? 0).toLocaleString('pt-BR')}</span>
                <span>Conv: {node.metrics?.conversionRate ?? 0}%</span>
                {showFinancials && (node.metrics?.revenue ?? 0) > 0 && (
                  <span className="text-emerald-700 font-semibold">
                    {formatMoney(node.metrics.revenue, funnel.currency)}
                  </span>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {isApproved && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Aprovada
                </span>
              )}
              {pendingCount > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
                  <MessageSquare className="w-3.5 h-3.5" />
                  {pendingCount} pendente(s)
                </span>
              )}
              {nodeFiles.length > 0 && (
                <span className="text-[11px] text-slate-400">
                  {nodeFiles.length} arquivo(s)
                </span>
              )}
            </div>
          </div>
        </button>

        {hasSubfunnel && node.childFunnelId && (
          <button
            type="button"
            onClick={() => onOpenSubfunnel?.(node.childFunnelId!)}
            className="w-full px-3.5 py-2 border-t border-slate-100 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 flex items-center justify-between cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <GitBranch className="w-3.5 h-3.5 text-slate-500" />
              Abrir subfunil vinculado
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 p-4">
      <div className="max-w-2xl mx-auto space-y-2.5">
        <div className="flex items-center justify-between text-xs text-slate-500 pb-1">
          <span className="font-medium text-slate-700">
            {orderedNodes.length} etapa(s) neste fluxo
          </span>
          <span>Toque em um card para revisar</span>
        </div>
        {orderedNodes.map(renderNodeRow)}
      </div>
    </div>
  );
}
