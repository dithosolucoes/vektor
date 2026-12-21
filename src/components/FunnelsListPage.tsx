import { useMemo, useState } from 'react';
import {
  BarChart3,
  ChevronRight,
  Code2,
  Copy,
  Eye,
  GitBranch,
  GitMerge,
  Layers,
  LayoutGrid,
  List,
  Network,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { buildFunnelTree, type FunnelTreeNode } from '../shared/fractalFunnel';
import { computeFunnelKPIs, formatCurrencyBRL, formatNumberBR } from '../shared/funnelMath';
import {
  FUNNEL_CATEGORY_LABELS,
  FUNNEL_OWNER_ENTITY_LABELS,
  FUNNEL_STATUS_LABELS,
  type BrandRecord,
  type CompanyRecord,
  type Funnel,
  type FunnelCategory,
  type FunnelStatus,
} from '../shared/types';

interface FunnelsListPageProps {
  funnels: Funnel[];
  companies?: CompanyRecord[];
  brands?: BrandRecord[];
  onOpenFunnel: (id: string, subTab?: 'canvas' | 'dashboard' | 'variations') => void;
  onCreateFunnel: (payload: {
    name: string;
    category: FunnelCategory;
    description: string;
    companyId?: string;
    brandId?: string;
  }) => Promise<void>;
  onDuplicateFunnel: (id: string) => Promise<void>;
  onDeleteFunnel: (id: string) => Promise<void>;
  onToggleStatus: (funnel: Funnel, nextStatus: FunnelStatus) => Promise<void>;
  onOpenJsonModal: () => void;
  onOpenAiCreator?: () => void;
  onOpenSubfunnelPopup?: (funnelId: string) => void;
}

export function FunnelsListPage({
  funnels,
  companies = [],
  brands = [],
  onOpenFunnel,
  onCreateFunnel,
  onDuplicateFunnel,
  onDeleteFunnel,
  onToggleStatus,
  onOpenJsonModal,
  onOpenAiCreator,
  onOpenSubfunnelPopup,
}: FunnelsListPageProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<FunnelCategory | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<FunnelStatus | 'all'>('all');
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [layerFilter, setLayerFilter] = useState<'all' | 'macro' | 'sub'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'table' | 'tree'>('tree');

  const [showNewModal, setShowNewModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<FunnelCategory>('trafego');
  const [newDesc, setNewDesc] = useState('');
  const [newBrandId, setNewBrandId] = useState('');
  const [creating, setCreating] = useState(false);

  const companyMap = useMemo(() => new Map(companies.map((c) => [c.id, c.name])), [companies]);
  const brandMap = useMemo(() => new Map(brands.map((b) => [b.id, b])), [brands]);

  const treeData = useMemo(() => buildFunnelTree(funnels), [funnels]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return funnels.filter((f) => {
      if (categoryFilter !== 'all' && f.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && f.status !== statusFilter) return false;
      if (layerFilter === 'macro' && (f.isSubfunnel || f.parentFunnelId)) return false;
      if (layerFilter === 'sub' && !f.isSubfunnel && !f.parentFunnelId) return false;
      if (brandFilter === 'standalone' && f.brandId) return false;
      if (brandFilter !== 'all' && brandFilter !== 'standalone' && f.brandId !== brandFilter) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q) ||
        (f.ownerEntityLabel ?? '').toLowerCase().includes(q)
      );
    });
  }, [funnels, search, categoryFilter, statusFilter, layerFilter, brandFilter]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const selectedBrand = newBrandId ? brandMap.get(newBrandId) : undefined;
      await onCreateFunnel({
        name: newName.trim(),
        category: newCategory,
        description: newDesc.trim(),
        companyId: selectedBrand?.companyId,
        brandId: selectedBrand?.id,
      });
      setNewName('');
      setNewDesc('');
      setNewBrandId('');
      setShowNewModal(false);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-6 bg-slate-50">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Page Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Todos os Funis</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Gerencie sua biblioteca completa de funis de tráfego, disparos, lançamentos e high-ticket.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenAiCreator && (
              <button
                type="button"
                onClick={onOpenAiCreator}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#09090B] hover:bg-[#1e293b] rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Criar com IA
              </button>
            )}
            <button
              type="button"
              onClick={onOpenJsonModal}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Code2 className="w-3.5 h-3.5" />
              Importar JSON
            </button>
            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Novo Funil em Branco
            </button>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative min-w-[220px] flex-1 max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar funil..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as FunnelCategory | 'all')}
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 cursor-pointer"
            >
              <option value="all">Todas as categorias</option>
              {Object.entries(FUNNEL_CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>

            {brands.length > 0 && (
              <select
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value)}
                className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 cursor-pointer"
              >
                <option value="all">Todas as marcas</option>
                <option value="standalone">Avulsos (sem marca)</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}

            <div className="flex items-center p-0.5 bg-slate-100 rounded-lg">
              {(['all', 'ativo', 'rascunho', 'pausado'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                    statusFilter === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st === 'all' ? 'Todos' : FUNNEL_STATUS_LABELS[st]}
                </button>
              ))}
            </div>
            <div className="flex items-center p-0.5 bg-slate-100 rounded-lg">
              {(['all', 'macro', 'sub'] as const).map((lf) => (
                <button
                  key={lf}
                  type="button"
                  onClick={() => setLayerFilter(lf)}
                  className={`px-2 py-1 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                    layerFilter === lf ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lf === 'all' ? 'Todas Camadas' : lf === 'macro' ? 'Macro' : `Subfunis (${treeData.subfunnelsCount})`}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('tree')}
              title="Árvore de Camadas (Fractal)"
              className={`px-2 py-1 text-[11px] font-medium rounded-md cursor-pointer flex items-center gap-1 ${
                viewMode === 'tree' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-500'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Árvore</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Visualização em Cards"
              className={`p-1.5 rounded-md cursor-pointer ${
                viewMode === 'grid' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              title="Visualização em Tabela"
              className={`p-1.5 rounded-md cursor-pointer ${
                viewMode === 'table' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Funnels Tree, Grid or Table */}
        {filtered.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="text-sm font-semibold text-slate-900">Nenhum funil encontrado</p>
            <p className="text-xs text-slate-500 mt-1">
              Ajuste os filtros ou crie um novo funil com IA, em branco ou via JSON.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {onOpenAiCreator && (
                <button
                  type="button"
                  onClick={onOpenAiCreator}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-[#09090B] hover:bg-[#1e293b] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Criar com IA
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowNewModal(true)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Novo Funil em Branco
              </button>
            </div>
          </div>
        ) : viewMode === 'tree' ? (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
            <div className="px-4 py-2.5 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <div className="flex items-center gap-2 font-medium text-slate-700">
                <Layers className="w-3.5 h-3.5 text-indigo-600" />
                <span>Arquitetura Fractal em Camadas</span>
                <span className="font-mono text-slate-400">
                  {treeData.roots.length} macro · {treeData.subfunnelsCount} subfunis · profundidade máx. {treeData.maxDepth}
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenJsonModal}
                className="text-indigo-600 hover:underline font-medium cursor-pointer"
              >
                Ver JSON Macro / Alimentar camadas
              </button>
            </div>
            {(() => {
              const filteredIds = new Set(filtered.map((f) => f.id));
              const renderNode = (tn: FunnelTreeNode): React.ReactNode => {
                const f = tn.funnel;
                const matchesSelf = filteredIds.has(f.id);
                const visibleChildren = tn.children.filter((ch) => {
                  const hasMatchInSubtree = (n: FunnelTreeNode): boolean =>
                    filteredIds.has(n.funnel.id) || n.children.some(hasMatchInSubtree);
                  return hasMatchInSubtree(ch);
                });
                if (!matchesSelf && visibleChildren.length === 0) return null;

                return (
                  <div key={f.id}>
                    <div
                      style={{ paddingLeft: `${16 + tn.depth * 26}px` }}
                      className="pr-4 py-3 hover:bg-slate-50/90 flex flex-wrap items-center justify-between gap-3 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        {tn.depth > 0 ? (
                          <span className="text-indigo-300 flex items-center shrink-0">
                            <ChevronRight className="w-3.5 h-3.5" />
                            <GitMerge className="w-3.5 h-3.5 text-indigo-500" />
                          </span>
                        ) : (
                          <Network className="w-4 h-4 text-blue-600 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenFunnel(f.id, 'canvas')}
                              className="text-sm font-semibold text-slate-900 hover:text-blue-600 truncate cursor-pointer text-left"
                            >
                              {f.name}
                            </button>
                            <span
                              className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
                                tn.depth === 0
                                  ? 'bg-blue-50 text-blue-700'
                                  : 'bg-indigo-50 text-indigo-700'
                              }`}
                            >
                              {tn.depth === 0 ? 'Macro' : `Nível ${tn.depth}`}
                              {f.ownerEntityType && tn.depth > 0
                                ? ` · ${FUNNEL_OWNER_ENTITY_LABELS[f.ownerEntityType]}`
                                : ''}
                            </span>
                            {tn.children.length > 0 && (
                              <span className="text-[10px] font-mono text-indigo-600">
                                {tn.children.length} {tn.children.length === 1 ? 'camada filha' : 'camadas filhas'}
                              </span>
                            )}
                            {tn.hasLegacySubflows > 0 && (
                              <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                                {tn.hasLegacySubflows} subfluxo(s) interno(s) legado
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {[
                              f.companyId ? companyMap.get(f.companyId) : null,
                              f.brandId ? brandMap.get(f.brandId)?.name : null,
                              f.ownerEntityLabel && tn.depth > 0 ? `Dentro de: ${f.ownerEntityLabel}` : null,
                              `${f.nodes.length} nós`,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <div className="hidden sm:flex items-center gap-3 font-mono text-[11px] tabular-nums">
                          <span className="text-slate-600">{formatNumberBR(tn.rollup.visitors)}</span>
                          <span className="text-blue-600 font-semibold">{tn.rollup.conversionRate}%</span>
                          <span className="text-emerald-600 font-semibold">
                            {formatCurrencyBRL(tn.rollup.revenue)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {onOpenSubfunnelPopup && (
                            <button
                              type="button"
                              onClick={() => onOpenSubfunnelPopup(f.id)}
                              title="Abrir em Popup rápido"
                              className="px-2.5 py-1 text-[11px] font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              Popup
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenFunnel(f.id, 'canvas')}
                            className="px-2.5 py-1 text-[11px] font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Network className="w-3 h-3" />
                            Abrir
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteFunnel(f.id)}
                            title="Excluir funil"
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                    {visibleChildren.length > 0 && (
                      <div className="border-t border-slate-100/80 divide-y divide-slate-100/80">
                        {visibleChildren.map(renderNode)}
                      </div>
                    )}
                  </div>
                );
              };
              return treeData.roots.map(renderNode);
            })()}
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((f) => {
              const k = computeFunnelKPIs(f);
              const activeVars = f.variations.filter((v) => v.isActive).length;
              return (
                <div
                  key={f.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between hover:border-slate-300 transition-colors"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span>
                        {FUNNEL_CATEGORY_LABELS[f.category]} · {f.nodes.length} nós
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleStatus(f, f.status === 'ativo' ? 'pausado' : 'ativo')}
                        className={`font-medium cursor-pointer ${
                          f.status === 'ativo' ? 'text-emerald-600' : 'text-slate-500'
                        }`}
                      >
                        {FUNNEL_STATUS_LABELS[f.status]}
                      </button>
                    </div>

                    <h3
                      onClick={() => onOpenFunnel(f.id, 'canvas')}
                      className="text-base font-semibold text-slate-900 mt-2 hover:text-blue-600 cursor-pointer"
                    >
                      {f.name}
                    </h3>
                    {(f.brandId || f.companyId) && (
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {[
                          f.companyId ? companyMap.get(f.companyId) : null,
                          f.brandId ? brandMap.get(f.brandId)?.name : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )}
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2 min-h-[32px]">
                      {f.description || 'Arquitetura visual pronta para edição e monitoramento.'}
                    </p>

                    <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-slate-100 text-xs font-mono tabular-nums">
                      <div>
                        <span className="text-[10px] font-sans text-slate-400 block">Tráfego</span>
                        <span className="font-semibold text-slate-900">{formatNumberBR(k.totalTraffic)}</span>
                      </div>
                      <div>
                        <span className="text-[10px] font-sans text-slate-400 block">Conv. Global</span>
                        <span className="font-semibold text-blue-600">{k.globalConversionRate}%</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] font-sans text-slate-400 block">Receita</span>
                        <span className="font-semibold text-emerald-600">{formatCurrencyBRL(k.totalRevenue)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenFunnel(f.id, 'canvas')}
                        className="px-2.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center gap-1 cursor-pointer"
                      >
                        <Network className="w-3.5 h-3.5" />
                        Canvas
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenFunnel(f.id, 'dashboard')}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1 cursor-pointer"
                      >
                        <BarChart3 className="w-3.5 h-3.5" />
                        Funil
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenFunnel(f.id, 'variations')}
                        title="Variações"
                        className="px-2 py-1.5 text-xs font-mono text-slate-600 border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1 cursor-pointer"
                      >
                        <GitBranch className="w-3.5 h-3.5" />
                        {activeVars}
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onDuplicateFunnel(f.id)}
                        title="Duplicar funil"
                        className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteFunnel(f.id)}
                        title="Excluir funil"
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-medium">
                  <th className="py-3 px-4">Funil</th>
                  <th className="py-3 px-4">Categoria</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Tráfego</th>
                  <th className="py-3 px-4 text-right">Conv. %</th>
                  <th className="py-3 px-4 text-right">Receita</th>
                  <th className="py-3 px-4 text-right">ROAS</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((f) => {
                  const k = computeFunnelKPIs(f);
                  return (
                    <tr key={f.id} className="hover:bg-slate-50/80 h-11">
                      <td className="px-4 font-semibold text-slate-900">
                        <button
                          type="button"
                          onClick={() => onOpenFunnel(f.id, 'canvas')}
                          className="hover:text-blue-600 cursor-pointer text-left"
                        >
                          {f.name}
                        </button>
                        {f.brandId && (
                          <div className="text-[10.5px] font-normal text-slate-400">
                            {brandMap.get(f.brandId)?.name}
                          </div>
                        )}
                      </td>
                      <td className="px-4 text-slate-500">{FUNNEL_CATEGORY_LABELS[f.category]}</td>
                      <td className="px-4">
                        <span className={f.status === 'ativo' ? 'text-emerald-600 font-medium' : 'text-slate-500'}>
                          {FUNNEL_STATUS_LABELS[f.status]}
                        </span>
                      </td>
                      <td className="px-4 text-right font-mono tabular-nums">{formatNumberBR(k.totalTraffic)}</td>
                      <td className="px-4 text-right font-mono tabular-nums text-blue-600">{k.globalConversionRate}%</td>
                      <td className="px-4 text-right font-mono tabular-nums text-emerald-600 font-semibold">
                        {formatCurrencyBRL(k.totalRevenue)}
                      </td>
                      <td className="px-4 text-right font-mono tabular-nums">{k.roas}x</td>
                      <td className="px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenFunnel(f.id, 'canvas')}
                            className="text-blue-600 hover:underline font-medium cursor-pointer"
                          >
                            Abrir
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicateFunnel(f.id)}
                            className="text-slate-500 hover:text-slate-800 cursor-pointer"
                          >
                            Duplicar
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create New Blank Funnel Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSubmit}
            className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md p-5 space-y-4"
          >
            <h2 className="text-base font-semibold text-slate-900">Criar Novo Funil</h2>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Nome do Funil</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ex: Funil Captação + Disparo WhatsApp"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Tipo / Categoria</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as FunnelCategory)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {Object.entries(FUNNEL_CATEGORY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Descrição</label>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Objetivo e principais canais do funil..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>

              {brands.length > 0 && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Marca / Empresa (Opcional)
                  </label>
                  <select
                    value={newBrandId}
                    onChange={(e) => setNewBrandId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">Avulso (sem marca)</option>
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {companyMap.get(b.companyId) ? `${companyMap.get(b.companyId)} · ` : ''}
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                {creating ? 'Criando...' : 'Criar e Abrir Canvas'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
