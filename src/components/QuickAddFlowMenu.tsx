import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  ChevronRight,
  GitBranch,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  FUNNEL_BLOCKS,
  getBlockStats,
  getRecommendedBlocksForNode,
  type FunnelBlockTemplate,
} from '../shared/funnelBlocks';
import { NODE_CATALOG, type FunnelNode, type NodeCatalogItem, type NodeTypeId } from '../shared/types';
import { getNodeVisualMeta } from './NodeIcon';

interface QuickAddFlowMenuProps {
  sourceNode: FunnelNode;
  quickAddTypes: NodeTypeId[];
  customBlocks: FunnelBlockTemplate[];
  onClose: () => void;
  onAddSingleNode: (item: NodeCatalogItem) => void;
  onAddFlowBlock: (blockId: string) => void;
  onDeleteCustomBlock: (blockId: string) => void;
  onOpenSaveSelection?: () => void;
}

export const QuickAddFlowMenu: React.FC<QuickAddFlowMenuProps> = ({
  sourceNode,
  quickAddTypes,
  customBlocks,
  onClose,
  onAddSingleNode,
  onAddFlowBlock,
  onDeleteCustomBlock,
  onOpenSaveSelection,
}) => {
  const [tab, setTab] = useState<'flows' | 'single'>('flows');
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [hoveredBlock, setHoveredBlock] = useState<FunnelBlockTemplate | null>(null);

  const recommended = useMemo(
    () => getRecommendedBlocksForNode(sourceNode.type, customBlocks),
    [sourceNode.type, customBlocks],
  );

  const recommendedIds = useMemo(() => new Set(recommended.map((b) => b.id)), [recommended]);

  const q = query.trim().toLowerCase();

  const filteredSingleNodes = useMemo(() => {
    if (!q) {
      return quickAddTypes
        .map((t) => NODE_CATALOG.find((c) => c.type === t))
        .filter((c): c is NodeCatalogItem => Boolean(c));
    }
    return NODE_CATALOG.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.shortDesc.toLowerCase().includes(q) ||
        c.type.toLowerCase().includes(q),
    ).slice(0, 14);
  }, [q, quickAddTypes]);

  const filterBlock = (b: FunnelBlockTemplate) => {
    if (!q) return true;
    return (
      b.title.toLowerCase().includes(q) ||
      b.subtitle.toLowerCase().includes(q) ||
      b.tag.toLowerCase().includes(q) ||
      b.nodes.some((n) => n.label.toLowerCase().includes(q))
    );
  };

  const filteredRec = recommended.filter(filterBlock);
  const filteredCustom = customBlocks.filter(filterBlock);
  const filteredAll = FUNNEL_BLOCKS.filter((b) => !recommendedIds.has(b.id) && filterBlock(b));

  const renderBlockRow = (blk: FunnelBlockTemplate) => {
    const meta = getNodeVisualMeta(blk.badgeType, 'action');
    const stats = getBlockStats(blk);
    return (
      <div
        key={blk.id}
        onMouseEnter={() => setHoveredBlock(blk)}
        onMouseLeave={() => setHoveredBlock((prev) => (prev?.id === blk.id ? null : prev))}
        className="group flex items-start gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-100/90 transition-colors"
      >
        <button
          type="button"
          onClick={() => onAddFlowBlock(blk.id)}
          className="flex-1 min-w-0 flex items-start gap-2 text-left cursor-pointer"
        >
          <span
            className={`w-6 h-6 rounded-md ${meta.badgeBg} ${meta.badgeText} flex items-center justify-center shrink-0 mt-0.5`}
          >
            {meta.icon}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1">
              <span className="text-[11.5px] font-semibold text-slate-900 truncate">{blk.title}</span>
              {blk.isCustom && (
                <Bookmark className="w-2.5 h-2.5 text-amber-600 shrink-0" />
              )}
            </span>
            <span className="block text-[10px] text-slate-500 leading-tight line-clamp-1 mt-0.5">
              {blk.subtitle}
            </span>
            <span className="mt-1 flex items-center gap-1.5 text-[9.5px] text-slate-400 font-mono">
              <span>{stats.cards} cards</span>
              {stats.decisions > 0 && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-0.5">
                    <GitBranch className="w-2.5 h-2.5" />
                    {stats.decisions}
                  </span>
                </>
              )}
              {stats.hasSla && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-0.5 text-emerald-700">
                    <ShieldCheck className="w-2.5 h-2.5" />
                    SLA
                  </span>
                </>
              )}
            </span>
          </span>
        </button>
        {blk.isCustom ? (
          <button
            type="button"
            title="Excluir modelo salvo"
            onClick={(e) => {
              e.stopPropagation();
              onDeleteCustomBlock(blk.id);
            }}
            className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        ) : (
          <ChevronRight className="w-3 h-3 text-slate-300 group-hover:text-slate-600 mt-2 shrink-0" />
        )}
      </div>
    );
  };

  return (
    <div
      data-canvas-ui="true"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className="absolute left-full top-1/2 -translate-y-1/2 ml-3 w-80 bg-white border border-slate-200 rounded-xl shadow-2xl z-40 overflow-hidden flex flex-col max-h-[430px]"
    >
      {/* Header */}
      <div className="px-2.5 pt-2 pb-1.5 border-b border-slate-100 space-y-1.5 bg-slate-50/70">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10.5px] font-semibold text-slate-800 block truncate">
              Conectar após: {sourceNode.label}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* 2 Tabs */}
        <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('single')}
            className={`py-1 text-[10.5px] font-semibold rounded-md cursor-pointer transition-colors ${
              tab === 'single' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Nó único
          </button>
          <button
            type="button"
            onClick={() => setTab('flows')}
            className={`py-1 text-[10.5px] font-semibold rounded-md cursor-pointer transition-colors flex items-center justify-center gap-1 ${
              tab === 'flows' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Sparkles className="w-3 h-3 text-indigo-600" />
            Fluxos prontos ({FUNNEL_BLOCKS.length + customBlocks.length})
          </button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              tab === 'flows' ? 'Buscar fluxo (pix, no-show, vácuo...)' : 'Buscar entre os 94 nós...'
            }
            className="w-full pl-6 pr-2 py-1 text-[11px] bg-white border border-slate-200 rounded-md text-slate-800 placeholder-slate-400 focus:outline-none focus:border-slate-400"
          />
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-1.5 space-y-2">
        {tab === 'single' ? (
          <div className="space-y-0.5">
            {filteredSingleNodes.length === 0 ? (
              <p className="text-[11px] text-slate-400 text-center py-4">Nenhum nó encontrado.</p>
            ) : (
              filteredSingleNodes.map((item) => {
                const meta = getNodeVisualMeta(item.type, item.category);
                return (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => onAddSingleNode(item)}
                    className="w-full px-2 py-1.5 rounded-lg hover:bg-slate-100 flex items-center gap-2 text-left text-xs text-slate-800 cursor-pointer"
                  >
                    <span
                      className={`w-5 h-5 rounded ${meta.badgeBg} ${meta.badgeText} flex items-center justify-center shrink-0`}
                    >
                      {meta.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-[11.5px]">{item.label}</span>
                      <span className="block truncate text-[9.5px] text-slate-400">{item.shortDesc}</span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        ) : (
          <>
            {filteredRec.length > 0 && (
              <div className="space-y-0.5">
                <div className="px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-indigo-600">
                  Recomendados para este card
                </div>
                {filteredRec.map(renderBlockRow)}
              </div>
            )}

            {filteredCustom.length > 0 && (
              <div className="space-y-0.5 pt-1 border-t border-slate-100">
                <div className="px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-amber-700">
                  Meus fluxos salvos
                </div>
                {filteredCustom.map(renderBlockRow)}
              </div>
            )}

            {(showAll || q.length > 0 || filteredRec.length === 0) && filteredAll.length > 0 && (
              <div className="space-y-0.5 pt-1 border-t border-slate-100">
                <div className="px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
                  Todos os modelos ({filteredAll.length})
                </div>
                {filteredAll.map(renderBlockRow)}
              </div>
            )}

            {filteredRec.length === 0 && filteredCustom.length === 0 && filteredAll.length === 0 && (
              <p className="text-[11px] text-slate-400 text-center py-4">Nenhum fluxo encontrado.</p>
            )}
          </>
        )}
      </div>

      {/* Hover Chain Preview */}
      {tab === 'flows' && hoveredBlock && (
        <div className="px-2.5 py-1.5 bg-slate-900 text-slate-100 border-t border-slate-700 text-[9.5px] leading-snug">
          <div className="font-semibold text-white truncate mb-0.5">
            Conecta automático · sem duplicar origem
          </div>
          <div className="text-slate-300 truncate">
            {hoveredBlock.nodes.map((n) => n.label).join(' → ')}
          </div>
        </div>
      )}

      {/* Footer */}
      {tab === 'flows' && (
        <div className="px-2.5 py-1.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-2 text-[10.5px]">
          {!q && filteredAll.length > 0 ? (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="text-slate-600 hover:text-slate-900 font-medium cursor-pointer"
            >
              {showAll ? 'Mostrar só recomendados' : `Ver todos (${FUNNEL_BLOCKS.length})`}
            </button>
          ) : (
            <span className="text-slate-400">Ctrl+Z desfaz</span>
          )}
          {onOpenSaveSelection && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSaveSelection();
              }}
              className="text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer"
            >
              + Salvar este como fluxo
            </button>
          )}
        </div>
      )}
    </div>
  );
};
