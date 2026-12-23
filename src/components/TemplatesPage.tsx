import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Blocks,
  Bookmark,
  Eye,
  FlaskConical,
  Layers,
  Loader2,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  FUNNEL_BLOCKS,
  deleteCustomFunnelBlock,
  loadCustomFunnelBlocks,
  type FunnelBlockTemplate,
} from '../shared/funnelBlocks.ts';
import type { FunnelTemplate } from '../shared/templates.ts';
import {
  ALL_FUNNEL_TEMPLATES,
  TEMPLATE_CHANNEL_LABELS,
  TEMPLATE_COLLECTION_LABELS,
  TEMPLATE_COMPLEXITY_LABELS,
  TEMPLATE_OBJECTIVE_LABELS,
  TEMPLATE_TICKET_LABELS,
  blockTemplateToFunnelTemplate,
  createZeroedTemplateCopy,
  type EnrichedFunnelTemplate,
  type TemplateChannel,
  type TemplateCollectionId,
  type TemplateComplexity,
  type TemplateObjective,
  type TemplateTicketTier,
} from '../shared/templateLibrary.ts';
import { TemplateMiniMap } from './TemplateMiniMap.tsx';
import { TemplatePreviewModal } from './TemplatePreviewModal.tsx';

interface TemplatesPageProps {
  onUseTemplate: (template: FunnelTemplate) => Promise<void>;
}

type TemplatesTab = 'funnels' | 'blocks' | 'saved';

export function TemplatesPage({ onUseTemplate }: TemplatesPageProps) {
  const [activeTab, setActiveTab] = useState<TemplatesTab>('funnels');
  const [query, setQuery] = useState('');
  const [collection, setCollection] = useState<'all' | TemplateCollectionId>('all');
  const [objective, setObjective] = useState<'all' | TemplateObjective>('all');
  const [ticketTier, setTicketTier] = useState<'all' | TemplateTicketTier>('all');
  const [channel, setChannel] = useState<'all' | TemplateChannel>('all');
  const [complexity, setComplexity] = useState<'all' | TemplateComplexity>('all');
  const [sandboxOnly, setSandboxOnly] = useState(false);

  const [blockTag, setBlockTag] = useState<string>('all');
  const [savedBlocks, setSavedBlocks] = useState<FunnelBlockTemplate[]>(() =>
    loadCustomFunnelBlocks(),
  );

  const [previewTemplate, setPreviewTemplate] = useState<EnrichedFunnelTemplate | null>(null);
  const [creatingId, setCreatingId] = useState<string | null>(null);

  const hasFilters =
    query.trim() !== '' ||
    collection !== 'all' ||
    objective !== 'all' ||
    ticketTier !== 'all' ||
    channel !== 'all' ||
    complexity !== 'all' ||
    sandboxOnly;

  const clearFilters = () => {
    setQuery('');
    setCollection('all');
    setObjective('all');
    setTicketTier('all');
    setChannel('all');
    setComplexity('all');
    setSandboxOnly(false);
  };

  const filteredFunnels = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_FUNNEL_TEMPLATES.filter((tpl) => {
      if (collection !== 'all' && tpl.meta.collection !== collection) return false;
      if (objective !== 'all' && tpl.meta.objective !== objective) return false;
      if (ticketTier !== 'all' && tpl.meta.ticketTier !== ticketTier && tpl.meta.ticketTier !== 'all') {
        return false;
      }
      if (channel !== 'all' && !tpl.meta.channels.includes(channel)) return false;
      if (complexity !== 'all' && tpl.meta.complexity !== complexity) return false;
      if (sandboxOnly && !tpl.meta.sandboxReady) return false;
      if (q) {
        const haystack = [
          tpl.name,
          tpl.description,
          TEMPLATE_COLLECTION_LABELS[tpl.meta.collection],
          TEMPLATE_OBJECTIVE_LABELS[tpl.meta.objective],
          tpl.meta.highlightMetricLabel ?? '',
          ...tpl.nodes.map((n) => n.label),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [query, collection, objective, ticketTier, channel, complexity, sandboxOnly]);

  const blockTags = useMemo(
    () => Array.from(new Set(FUNNEL_BLOCKS.map((b) => b.tag))).sort(),
    [],
  );

  const filteredBlocks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FUNNEL_BLOCKS.filter((blk) => {
      if (blockTag !== 'all' && blk.tag !== blockTag) return false;
      if (q) {
        const hay = `${blk.title} ${blk.subtitle} ${blk.tag}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [query, blockTag]);

  const filteredSaved = useMemo(() => {
    const q = query.trim().toLowerCase();
    return savedBlocks.filter((blk) => {
      if (!q) return true;
      return `${blk.title} ${blk.subtitle} ${blk.tag}`.toLowerCase().includes(q);
    });
  }, [savedBlocks, query]);

  const handleCreateFromTemplate = async (
    tpl: FunnelTemplate,
    opts?: { startEmpty?: boolean },
  ) => {
    setCreatingId(tpl.id);
    try {
      const finalTpl = opts?.startEmpty ? createZeroedTemplateCopy(tpl) : tpl;
      await onUseTemplate(finalTpl);
      setPreviewTemplate(null);
    } finally {
      setCreatingId(null);
    }
  };

  const handleDeleteSaved = (id: string) => {
    setSavedBlocks(deleteCustomFunnelBlock(id));
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-50">
      <div className="max-w-7xl mx-auto px-6 py-6 space-y-5">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Biblioteca de Modelos
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Escolha um funil completo, um bloco pronto ou um modelo salvo da sua equipe para começar em segundos.
            </p>
          </div>

          <div className="relative w-full md:w-72 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar modelo, canal ou etapa..."
              className="w-full h-9 pl-8 pr-8 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/10"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="p-1 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                aria-label="Limpar busca"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* 3 Main Tabs */}
        <div className="flex items-center gap-6 border-b border-slate-200 text-xs overflow-x-auto">
          {(
            [
              {
                id: 'funnels',
                label: `Funis Completos (${ALL_FUNNEL_TEMPLATES.length})`,
                icon: Layers,
              },
              {
                id: 'blocks',
                label: `Blocos Plug-and-Play (${FUNNEL_BLOCKS.length})`,
                icon: Blocks,
              },
              {
                id: 'saved',
                label: `Meus Modelos (${savedBlocks.length})`,
                icon: Bookmark,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-2.5 flex items-center gap-1.5 font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: FULL FUNNELS */}
        {activeTab === 'funnels' && (
          <div className="space-y-4">
            {/* Compact Filter Row */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={collection}
                onChange={(e) => setCollection(e.target.value as 'all' | TemplateCollectionId)}
                aria-label="Filtrar por coleção"
                className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-slate-700"
              >
                <option value="all">Todas as coleções</option>
                {(Object.keys(TEMPLATE_COLLECTION_LABELS) as TemplateCollectionId[]).map((k) => (
                  <option key={k} value={k}>
                    {TEMPLATE_COLLECTION_LABELS[k]}
                  </option>
                ))}
              </select>

              <select
                value={objective}
                onChange={(e) => setObjective(e.target.value as 'all' | TemplateObjective)}
                aria-label="Filtrar por objetivo"
                className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-slate-700"
              >
                <option value="all">Todos os objetivos</option>
                {(Object.keys(TEMPLATE_OBJECTIVE_LABELS) as TemplateObjective[]).map((k) => (
                  <option key={k} value={k}>
                    {TEMPLATE_OBJECTIVE_LABELS[k]}
                  </option>
                ))}
              </select>

              <select
                value={ticketTier}
                onChange={(e) => setTicketTier(e.target.value as 'all' | TemplateTicketTier)}
                aria-label="Filtrar por ticket"
                className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-slate-700"
              >
                <option value="all">Qualquer ticket</option>
                {(['low', 'mid', 'high', 'b2b'] as TemplateTicketTier[]).map((k) => (
                  <option key={k} value={k}>
                    {TEMPLATE_TICKET_LABELS[k]}
                  </option>
                ))}
              </select>

              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as 'all' | TemplateChannel)}
                aria-label="Filtrar por canal"
                className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-slate-700"
              >
                <option value="all">Todos os canais</option>
                {(Object.keys(TEMPLATE_CHANNEL_LABELS) as TemplateChannel[]).map((k) => (
                  <option key={k} value={k}>
                    {TEMPLATE_CHANNEL_LABELS[k]}
                  </option>
                ))}
              </select>

              <select
                value={complexity}
                onChange={(e) => setComplexity(e.target.value as 'all' | TemplateComplexity)}
                aria-label="Filtrar por complexidade"
                className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-slate-700"
              >
                <option value="all">Qualquer nível</option>
                {(Object.keys(TEMPLATE_COMPLEXITY_LABELS) as TemplateComplexity[]).map((k) => (
                  <option key={k} value={k}>
                    {TEMPLATE_COMPLEXITY_LABELS[k]}
                  </option>
                ))}
              </select>

              <label className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg flex items-center gap-1.5 text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={sandboxOnly}
                  onChange={(e) => setSandboxOnly(e.target.checked)}
                />
                <span>Pronto pro Sandbox</span>
              </label>

              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="h-8 px-2.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Limpar filtros
                </button>
              )}

              <span className="ml-auto text-[11px] text-slate-500 tabular-nums">
                {filteredFunnels.length} modelo{filteredFunnels.length === 1 ? '' : 's'}
              </span>
            </div>

            {filteredFunnels.length === 0 ? (
              <div className="py-14 text-center bg-white border border-dashed border-slate-200 rounded-xl space-y-2">
                <div className="text-sm font-medium text-slate-700">Nenhum modelo encontrado</div>
                <p className="text-xs text-slate-500">Tente limpar os filtros ou buscar por outro termo.</p>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-2 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Mostrar todos
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredFunnels.map((tpl) => {
                  const busy = creatingId === tpl.id;
                  return (
                    <article
                      key={tpl.id}
                      className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between hover:border-slate-300 transition-colors"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="truncate font-medium">
                            {TEMPLATE_COLLECTION_LABELS[tpl.meta.collection]}
                          </span>
                          <span className="font-mono tabular-nums shrink-0">
                            {tpl.nodes.length} nós · ROAS {tpl.estimatedROAS}
                          </span>
                        </div>

                        <TemplateMiniMap
                          nodes={tpl.nodes}
                          edges={tpl.edges}
                          zones={tpl.zones}
                          heightClass="h-28"
                        />

                        <div>
                          <h2 className="text-sm font-semibold text-slate-900 leading-snug">
                            {tpl.name}
                          </h2>
                          <p className="text-xs text-slate-600 mt-1 line-clamp-2 leading-relaxed">
                            {tpl.description}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
                          <span>{TEMPLATE_OBJECTIVE_LABELS[tpl.meta.objective]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{TEMPLATE_COMPLEXITY_LABELS[tpl.meta.complexity]}</span>
                          {tpl.meta.sandboxReady && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-indigo-700 font-medium inline-flex items-center gap-1">
                                <FlaskConical className="w-3 h-3" />
                                Sandbox
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setPreviewTemplate(tpl)}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg flex items-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Prévia
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleCreateFromTemplate(tpl)}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {busy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <>
                              <span>Usar modelo</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </>
                          )}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: PLUG-AND-PLAY BLOCKS */}
        {activeTab === 'blocks' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={blockTag}
                onChange={(e) => setBlockTag(e.target.value)}
                aria-label="Filtrar blocos por categoria"
                className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-slate-700"
              >
                <option value="all">Todas as categorias ({FUNNEL_BLOCKS.length})</option>
                {blockTags.map((tag) => (
                  <option key={tag} value={tag}>
                    {tag}
                  </option>
                ))}
              </select>
              <span className="ml-auto text-[11px] text-slate-500 tabular-nums">
                {filteredBlocks.length} bloco{filteredBlocks.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredBlocks.map((blk) => {
                const asTpl = blockTemplateToFunnelTemplate(blk);
                const busy = creatingId === asTpl.id;
                return (
                  <article
                    key={blk.id}
                    className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between hover:border-slate-300 transition-colors"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span className="font-medium">{blk.tag}</span>
                        <span className="font-mono tabular-nums">{blk.nodes.length} etapas</span>
                      </div>
                      <TemplateMiniMap nodes={asTpl.nodes} edges={asTpl.edges} heightClass="h-24" />
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">{blk.title}</h3>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">{blk.subtitle}</p>
                      </div>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-100 flex justify-end">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleCreateFromTemplate(asTpl)}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {busy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <>
                            <span>Criar funil com bloco</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: SAVED CUSTOM MODELS */}
        {activeTab === 'saved' && (
          <div className="space-y-4">
            {filteredSaved.length === 0 ? (
              <div className="py-14 text-center bg-white border border-dashed border-slate-200 rounded-xl space-y-1.5">
                <div className="text-sm font-medium text-slate-700">
                  Nenhum modelo salvo ainda
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  No editor visual do funil, selecione etapas (ou o funil inteiro) e salve como fluxo reutilizável — ele aparecerá aqui para toda a equipe.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredSaved.map((blk) => {
                  const asTpl = blockTemplateToFunnelTemplate(blk);
                  const busy = creatingId === asTpl.id;
                  return (
                    <article
                      key={blk.id}
                      className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span className="font-medium">{blk.tag || 'Salvo'}</span>
                          <span className="font-mono tabular-nums">{blk.nodes.length} etapas</span>
                        </div>
                        <TemplateMiniMap nodes={asTpl.nodes} edges={asTpl.edges} heightClass="h-24" />
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">{blk.title}</h3>
                          <p className="text-xs text-slate-600 mt-1">{blk.subtitle}</p>
                        </div>
                      </div>
                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleDeleteSaved(blk.id)}
                          title="Excluir modelo salvo"
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleCreateFromTemplate(asTpl)}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {busy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <>
                              <span>Usar modelo</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </>
                          )}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {previewTemplate && (
        <TemplatePreviewModal
          template={previewTemplate}
          onClose={() => setPreviewTemplate(null)}
          onUse={(tpl, opts) => void handleCreateFromTemplate(tpl, opts)}
        />
      )}
    </div>
  );
}
