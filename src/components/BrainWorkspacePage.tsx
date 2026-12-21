import { useMemo, useState } from 'react';
import {
  Bot,
  Calendar,
  CheckSquare,
  FileStack,
  GitFork,
  Kanban,
  Layers,
  LayoutList,
  Plus,
  Search,
  ShieldCheck,
  Table2,
  Target,
  Trash2,
  Workflow,
} from 'lucide-react';
import {
  createBrainItemApi,
  createBrainTaskApi,
  createBrainTemplateApi,
  deleteBrainGoalApi,
  deleteBrainTaskApi,
  deleteBrainTemplateApi,
  updateBrainTaskApi,
  upsertBrainGoalApi,
} from '../lib/brainApi.ts';
import {
  BRAIN_ITEM_KIND_LABELS,
  BRAIN_ITEM_STATUS_LABELS,
  BRAIN_TASK_PRIORITY_LABELS,
  BRAIN_TASK_STATUS_LABELS,
  pluralizePt,
  type BrainGoal,
  type BrainItem,
  type BrainItemKind,
  type BrainItemStatus,
  type BrainState,
  type BrainTask,
  type BrainTaskPriority,
  type BrainTaskStatus,
} from '../shared/brainTypes.ts';
import type { BrandRecord, CompanyRecord, Funnel, ProductRecord } from '../shared/types.ts';
import { BrainAiPanel, BrainAutomationPanel } from './BrainOpsPanels.tsx';

interface BrainWorkspacePageProps {
  brain: BrainState;
  companies: CompanyRecord[];
  brands: BrandRecord[];
  products: ProductRecord[];
  funnels: Funnel[];
  onRefresh: (msg?: string) => Promise<void>;
  onOpenItem: (item: BrainItem) => void;
  onOpenOrCreateTaskSubfunnel?: (task: BrainTask) => void;
  onOpenOrCreateGoalSubfunnel?: (goal: BrainGoal) => void;
  onGoToOperation?: () => void;
}

type MainTab = 'knowledge' | 'tasks' | 'goals' | 'templates' | 'automation' | 'governance' | 'ai';
type ViewMode = 'list' | 'table' | 'kanban' | 'calendar' | 'timeline' | 'graph' | 'executive';

function formatBRL(v: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(v || 0);
}

const KANBAN_ITEM_COLS: BrainItemStatus[] = ['captura', 'rascunho', 'revisao', 'aprovado', 'em_uso', 'vencedor'];
const KANBAN_TASK_COLS: BrainTaskStatus[] = ['backlog', 'todo', 'in_progress', 'review', 'done'];

export function BrainWorkspacePage({
  brain,
  companies,
  brands,
  products,
  funnels,
  onRefresh,
  onOpenItem,
  onOpenOrCreateTaskSubfunnel,
  onOpenOrCreateGoalSubfunnel,
  onGoToOperation,
}: BrainWorkspacePageProps) {
  const [tab, setTab] = useState<MainTab>('knowledge');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [search, setSearch] = useState('');
  const [filterKind, setFilterKind] = useState<string>('all');
  const [filterBrand, setFilterBrand] = useState<string>('all');

  // Inline create item
  const [newTitle, setNewTitle] = useState('');
  const [newKind, setNewKind] = useState<BrainItemKind>('idea');
  const [newTemplateId, setNewTemplateId] = useState('');

  // Inline create task
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPriority, setTaskPriority] = useState<BrainTaskPriority>('media');
  const [taskAssignee, setTaskAssignee] = useState('Operador Principal');
  const [taskDue, setTaskDue] = useState('');
  const [taskFilterOwner, setTaskFilterOwner] = useState('all');

  // Inline create goal
  const [goalTitle, setGoalTitle] = useState('');
  const [goalMetric, setGoalMetric] = useState('Receita');
  const [goalTarget, setGoalTarget] = useState(100000);
  const [goalCurrent, setGoalCurrent] = useState(0);
  const [goalUnit, setGoalUnit] = useState<'BRL' | '%' | 'count' | 'x'>('BRL');

  // Inline create template
  const [tplName, setTplName] = useState('');
  const [tplKind, setTplKind] = useState<BrainItemKind>('document');
  const [tplDesc, setTplDesc] = useState('');

  const brandMap = useMemo(() => new Map(brands.map((b) => [b.id, b])), [brands]);
  const funnelMap = useMemo(() => new Map(funnels.map((f) => [f.id, f])), [funnels]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return brain.items.filter((i) => {
      if (filterKind !== 'all' && i.kind !== filterKind) return false;
      if (filterBrand !== 'all' && i.brandId !== filterBrand) return false;
      if (!q) return true;
      return (
        i.title.toLowerCase().includes(q) ||
        i.summary.toLowerCase().includes(q) ||
        i.tags.some((t) => t.toLowerCase().includes(q)) ||
        (i.customTypeLabel ?? '').toLowerCase().includes(q)
      );
    });
  }, [brain.items, filterKind, filterBrand, search]);

  const filteredTasks = useMemo(() => {
    return brain.tasks.filter((t) => {
      if (taskFilterOwner !== 'all' && t.assigneeName !== taskFilterOwner) return false;
      if (filterBrand !== 'all' && t.brandId !== filterBrand) return false;
      return true;
    });
  }, [brain.tasks, taskFilterOwner, filterBrand]);

  const totalCostDirect = useMemo(
    () =>
      brain.items.reduce((s, i) => s + (i.costDirect ?? 0), 0) +
      brain.tasks.reduce((s, t) => s + (t.cost ?? 0), 0),
    [brain.items, brain.tasks],
  );
  const totalCostMonthly = useMemo(
    () => brain.items.reduce((s, i) => s + (i.costMonthly ?? 0), 0),
    [brain.items],
  );

  const uniqueAssignees = useMemo(() => {
    const set = new Set<string>();
    for (const u of brain.users) set.add(u.name);
    for (const t of brain.tasks) if (t.assigneeName) set.add(t.assigneeName);
    return Array.from(set);
  }, [brain.users, brain.tasks]);

  const handleQuickCreateItem = async () => {
    if (!newTitle.trim()) return;
    const brand = filterBrand !== 'all' ? brands.find((b) => b.id === filterBrand) : undefined;
    const res = await createBrainItemApi({
      title: newTitle.trim(),
      kind: newKind,
      templateId: newTemplateId || undefined,
      companyId: brand?.companyId,
      brandId: brand?.id,
    });
    setNewTitle('');
    await onRefresh('Item adicionado ao Cérebro.');
    onOpenItem(res.item);
  };

  const handleQuickCreateTask = async () => {
    if (!taskTitle.trim()) return;
    const brand = filterBrand !== 'all' ? brands.find((b) => b.id === filterBrand) : undefined;
    await createBrainTaskApi({
      title: taskTitle.trim(),
      priority: taskPriority,
      assigneeName: taskAssignee,
      dueDate: taskDue || undefined,
      companyId: brand?.companyId,
      brandId: brand?.id,
    });
    setTaskTitle('');
    await onRefresh('Tarefa criada.');
  };

  // Universal Knowledge Graph SVG layout
  const graphNodes = useMemo(() => {
    const slice = filteredItems.slice(0, 14);
    const r = 170;
    const cx = 360;
    const cy = 210;
    return slice.map((item, idx) => {
      const angle = (idx / Math.max(1, slice.length)) * Math.PI * 2 - Math.PI / 2;
      return {
        item,
        x: cx + Math.cos(angle) * r,
        y: cy + Math.sin(angle) * (r * 0.72),
      };
    });
  }, [filteredItems]);
  const graphNodeMap = useMemo(() => new Map(graphNodes.map((g) => [g.item.id, g])), [graphNodes]);

  return (
    <div className="h-full flex flex-col bg-[#F8FAFC] overflow-hidden">
      {/* Page Header & Module Tabs */}
      <div className="bg-white border-b border-slate-200 px-4 sm:px-6 pt-4 shrink-0">
        <div className="flex items-start justify-between gap-4 flex-wrap pb-3">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Cérebro Operacional Universal</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {pluralizePt(brain.items.length, 'registro', 'registros')} ·{' '}
              {pluralizePt(brain.tasks.filter((t) => t.status !== 'done').length, 'tarefa aberta', 'tarefas abertas')} ·{' '}
              {pluralizePt(brain.links.length, 'vínculo', 'vínculos')} no grafo · {companies.length} empresa(s) · {products.length} produto(s)
            </p>
          </div>
          <select
            value={filterBrand}
            onChange={(e) => setFilterBrand(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
          >
            <option value="all">Todas as marcas</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        <nav className="flex items-center gap-1 overflow-x-auto pb-0 -mb-px">
          {[
            { id: 'knowledge', label: 'Acervo & Estratégia', icon: FileStack },
            { id: 'tasks', label: 'Meu Dia & Tarefas', icon: CheckSquare },
            { id: 'goals', label: 'Metas & Custos', icon: Target },
            { id: 'templates', label: 'Templates', icon: LayoutList },
            { id: 'automation', label: 'Regras & Provas', icon: Workflow },
            { id: 'governance', label: 'Equipe & Backup', icon: ShieldCheck },
            { id: 'ai', label: 'IA do Cérebro', icon: Bot },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as MainTab)}
                className={`px-3 py-2.5 text-xs font-medium border-b-2 flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'border-blue-600 text-blue-700'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="max-w-7xl mx-auto space-y-5">
          {tab === 'knowledge' && (
            <>
              {/* Create + Filter + Multi-View Switcher */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                  <input
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleQuickCreateItem()}
                    placeholder="Criar qualquer coisa: ideia, estratégia, ativo, documento, decisão, referência, aprendizado ou playbook..."
                    className="md:col-span-5 px-3 py-2 text-xs border border-slate-200 rounded-lg outline-none focus:border-blue-500"
                  />
                  <select
                    value={newKind}
                    onChange={(e) => setNewKind(e.target.value as BrainItemKind)}
                    className="md:col-span-2 px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    {Object.entries(BRAIN_ITEM_KIND_LABELS).map(([k, l]) => (
                      <option key={k} value={k}>
                        {l}
                      </option>
                    ))}
                  </select>
                  <select
                    value={newTemplateId}
                    onChange={(e) => setNewTemplateId(e.target.value)}
                    className="md:col-span-3 px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">Em branco (sem molde)</option>
                    {brain.templates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        Molde: {tpl.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleQuickCreateItem}
                    className="md:col-span-2 px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Criar
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 flex-wrap border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Filtrar..."
                        className="pl-8 pr-2.5 py-1 text-xs border border-slate-200 rounded-lg w-44 outline-none focus:border-blue-500"
                      />
                    </div>
                    <select
                      value={filterKind}
                      onChange={(e) => setFilterKind(e.target.value)}
                      className="px-2.5 py-1 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="all">Todos os tipos ({brain.items.length})</option>
                      {Object.entries(BRAIN_ITEM_KIND_LABELS).map(([k, l]) => (
                        <option key={k} value={k}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Multi-view switcher over the exact same data */}
                  <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200/70 overflow-x-auto">
                    {([
                      ['list', 'Lista', LayoutList],
                      ['table', 'Tabela', Table2],
                      ['kanban', 'Kanban', Kanban],
                      ['calendar', 'Calendário', Calendar],
                      ['timeline', 'Timeline', Workflow],
                      ['graph', 'Grafo', GitFork],
                      ['executive', 'Executivo', Target],
                    ] as Array<[ViewMode, string, typeof LayoutList]>).map(([mode, lbl, Icon]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setViewMode(mode)}
                        className={`px-2 py-1 text-[11px] font-medium rounded flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                          viewMode === mode ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        <span className="hidden sm:inline">{lbl}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* VIEW: List */}
              {viewMode === 'list' && (
                <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {filteredItems.length === 0 ? (
                    <div className="p-10 text-center text-xs text-slate-400">
                      Nenhum registro encontrado. Crie acima ou use a Captura Rápida.
                    </div>
                  ) : (
                    filteredItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onOpenItem(item)}
                        className="w-full px-5 py-3.5 text-left hover:bg-slate-50 flex items-center justify-between gap-4 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] text-slate-500">
                            {item.customTypeLabel || BRAIN_ITEM_KIND_LABELS[item.kind]} · {BRAIN_ITEM_STATUS_LABELS[item.status]}
                            {item.brandId && brandMap.get(item.brandId) ? ` · ${brandMap.get(item.brandId)!.name}` : ''}
                            {item.funnelId && funnelMap.get(item.funnelId) ? ` · ${funnelMap.get(item.funnelId)!.name}` : ''}
                          </div>
                          <div className="text-sm font-semibold text-slate-900 truncate mt-0.5">{item.title}</div>
                          {item.summary && (
                            <div className="text-xs text-slate-500 truncate mt-0.5">{item.summary}</div>
                          )}
                        </div>
                        <div className="text-right shrink-0 font-mono tabular-nums text-[11px] text-slate-400">
                          {item.ideaScore ? (
                            <div className="text-blue-700 font-semibold">Score {item.ideaScore.score}</div>
                          ) : null}
                          <div>{item.ownerName || 'Sem dono'}</div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              )}

              {/* VIEW: Table */}
              {viewMode === 'table' && (
                <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] text-slate-500">
                        <th className="py-2.5 px-4 font-semibold">Título</th>
                        <th className="py-2.5 px-3 font-semibold">Tipo</th>
                        <th className="py-2.5 px-3 font-semibold">Status</th>
                        <th className="py-2.5 px-3 font-semibold">Dono</th>
                        <th className="py-2.5 px-3 font-semibold">Marca</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Custo</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Blocos</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredItems.map((item) => (
                        <tr
                          key={item.id}
                          onClick={() => onOpenItem(item)}
                          className="hover:bg-slate-50 cursor-pointer"
                        >
                          <td className="py-2.5 px-4 font-medium text-slate-900">{item.title}</td>
                          <td className="py-2.5 px-3 text-slate-600">{item.customTypeLabel || BRAIN_ITEM_KIND_LABELS[item.kind]}</td>
                          <td className="py-2.5 px-3 text-slate-600">{BRAIN_ITEM_STATUS_LABELS[item.status]}</td>
                          <td className="py-2.5 px-3 text-slate-500">{item.ownerName || '-'}</td>
                          <td className="py-2.5 px-3 text-slate-500">{item.brandId ? brandMap.get(item.brandId)?.name ?? '-' : 'Geral'}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                            {formatBRL((item.costDirect ?? 0) + (item.costMonthly ?? 0))}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">
                            {item.blocks.length}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* VIEW: Kanban */}
              {viewMode === 'kanban' && (
                <div className="flex gap-3 overflow-x-auto pb-2">
                  {KANBAN_ITEM_COLS.map((col) => {
                    const colItems = filteredItems.filter((i) => i.status === col);
                    return (
                      <div key={col} className="w-64 shrink-0 bg-slate-100/70 border border-slate-200 rounded-xl p-2.5 space-y-2">
                        <div className="flex items-center justify-between px-1">
                          <span className="text-xs font-semibold text-slate-700">{BRAIN_ITEM_STATUS_LABELS[col]}</span>
                          <span className="text-[11px] font-mono text-slate-400">{colItems.length}</span>
                        </div>
                        {colItems.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onOpenItem(item)}
                            className="w-full text-left bg-white border border-slate-200 hover:border-blue-400 rounded-lg p-3 space-y-1 cursor-pointer"
                          >
                            <div className="text-[10px] text-slate-400">
                              {item.customTypeLabel || BRAIN_ITEM_KIND_LABELS[item.kind]}
                            </div>
                            <div className="text-xs font-semibold text-slate-900 line-clamp-2">{item.title}</div>
                            <div className="text-[10px] text-slate-500">{item.ownerName || 'Sem dono'}</div>
                          </button>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* VIEW: Calendar */}
              {viewMode === 'calendar' && (
                <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                  <div className="px-5 py-3 text-xs font-semibold text-slate-700 bg-slate-50">
                    Agenda & Prazos (Itens + Tarefas)
                  </div>
                  {[
                    ...filteredItems
                      .filter((i) => i.dueDate || i.decisionMeta?.reviewDate)
                      .map((i) => ({
                        id: i.id,
                        date: (i.dueDate || i.decisionMeta?.reviewDate || '').slice(0, 10),
                        title: i.title,
                        kind: BRAIN_ITEM_KIND_LABELS[i.kind],
                        onClick: () => onOpenItem(i),
                      })),
                    ...filteredTasks
                      .filter((t) => t.dueDate)
                      .map((t) => ({
                        id: t.id,
                        date: (t.dueDate || '').slice(0, 10),
                        title: t.title,
                        kind: 'Tarefa',
                        onClick: () => setTab('tasks'),
                      })),
                  ]
                    .sort((a, b) => a.date.localeCompare(b.date))
                    .map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={ev.onClick}
                        className="w-full px-5 py-3 flex items-center justify-between text-xs hover:bg-slate-50 cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-mono tabular-nums text-slate-500 shrink-0">{ev.date}</span>
                          <span className="font-medium text-slate-900 truncate">{ev.title}</span>
                        </div>
                        <span className="text-[11px] text-slate-400 shrink-0">{ev.kind}</span>
                      </button>
                    ))}
                  {filteredItems.every((i) => !i.dueDate && !i.decisionMeta?.reviewDate) &&
                    filteredTasks.every((t) => !t.dueDate) && (
                      <div className="p-8 text-center text-xs text-slate-400">
                        Defina prazos em tarefas ou revisões em decisões para vê-los no calendário.
                      </div>
                    )}
                </div>
              )}

              {/* VIEW: Timeline */}
              {viewMode === 'timeline' && (
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  {[...filteredItems]
                    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
                    .map((item) => (
                      <div key={item.id} className="flex items-start gap-4 pb-3 border-b border-slate-100 last:border-0">
                        <div className="text-[11px] font-mono tabular-nums text-slate-400 w-28 shrink-0">
                          {new Date(item.updatedAt).toLocaleDateString('pt-BR')}
                        </div>
                        <button type="button" onClick={() => onOpenItem(item)} className="text-left min-w-0 cursor-pointer group">
                          <div className="text-xs font-semibold text-slate-900 group-hover:text-blue-600">{item.title}</div>
                          <div className="text-[11px] text-slate-500">
                            {BRAIN_ITEM_KIND_LABELS[item.kind]} · {BRAIN_ITEM_STATUS_LABELS[item.status]} · {item.versions.length} versão(ões)
                          </div>
                        </button>
                      </div>
                    ))}
                </div>
              )}

              {/* VIEW: Knowledge Graph SVG */}
              {viewMode === 'graph' && (
                <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
                  <div className="text-[11px] text-slate-500 mb-2">
                    Mapa interativo de vínculos bidirecionais ({brain.links.length} conexões). Clique em qualquer nó para abrir.
                  </div>
                  <svg viewBox="0 0 720 420" className="w-full h-[400px]">
                    {brain.links.map((l) => {
                      const s = graphNodeMap.get(l.sourceId);
                      const t = graphNodeMap.get(l.targetId);
                      if (!s || !t) return null;
                      return (
                        <line
                          key={l.id}
                          x1={s.x}
                          y1={s.y}
                          x2={t.x}
                          y2={t.y}
                          stroke="#94A3B8"
                          strokeWidth="1.6"
                        />
                      );
                    })}
                    {graphNodes.map(({ item, x, y }) => (
                      <g
                        key={item.id}
                        transform={`translate(${x}, ${y})`}
                        onClick={() => onOpenItem(item)}
                        className="cursor-pointer"
                      >
                        <rect
                          x={-68}
                          y={-22}
                          width={136}
                          height={44}
                          rx={8}
                          fill="#FFFFFF"
                          stroke={item.status === 'vencedor' ? '#10B981' : '#CBD5E1'}
                          strokeWidth="1.4"
                        />
                        <text textAnchor="middle" y={-3} fontSize="10" fontWeight="600" fill="#0F172A">
                          {item.title.slice(0, 20)}
                        </text>
                        <text textAnchor="middle" y={12} fontSize="9" fill="#64748B">
                          {BRAIN_ITEM_KIND_LABELS[item.kind]}
                        </text>
                      </g>
                    ))}
                  </svg>
                </div>
              )}

              {/* VIEW: Executive Summary */}
              {viewMode === 'executive' && (
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  {[
                    { label: 'Total no Cérebro', val: String(brain.items.length), sub: `${brain.items.filter((i) => i.status === 'vencedor').length} vencedor(es)` },
                    { label: 'Ideias em Triagem', val: String(brain.items.filter((i) => i.kind === 'idea' && i.status === 'captura').length), sub: 'prontas para pontuar' },
                    { label: 'Decisões Registradas', val: String(brain.items.filter((i) => i.kind === 'decision').length), sub: `${brain.items.filter((i) => i.kind === 'learning').length} aprendizado(s)` },
                    { label: 'Custo Operacional Registrado', val: formatBRL(totalCostDirect), sub: `${formatBRL(totalCostMonthly)}/mês recorrente` },
                  ].map((kpi) => (
                    <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
                      <div className="text-[11px] text-slate-500">{kpi.label}</div>
                      <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">{kpi.val}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{kpi.sub}</div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'tasks' && (
            <div className="space-y-4">
              {/* Create task */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 grid grid-cols-1 md:grid-cols-12 gap-2">
                <input
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleQuickCreateTask()}
                  placeholder="Nova tarefa..."
                  className="md:col-span-4 px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
                <select value={taskPriority} onChange={(e) => setTaskPriority(e.target.value as BrainTaskPriority)} className="md:col-span-2 px-2 py-2 text-xs border border-slate-200 rounded-lg bg-white">
                  {Object.entries(BRAIN_TASK_PRIORITY_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
                <select value={taskAssignee} onChange={(e) => setTaskAssignee(e.target.value)} className="md:col-span-2 px-2 py-2 text-xs border border-slate-200 rounded-lg bg-white">
                  {uniqueAssignees.map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
                <input type="date" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} className="md:col-span-2 px-2 py-2 text-xs border border-slate-200 rounded-lg" />
                <button type="button" onClick={handleQuickCreateTask} className="md:col-span-2 px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer">
                  + Criar Tarefa
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs flex-wrap">
                <span className="font-semibold text-slate-700">
                  Carga do Time · {pluralizePt(filteredTasks.filter((t) => t.status !== 'done').length, 'pendência ativa', 'pendências ativas')}
                </span>
                <select value={taskFilterOwner} onChange={(e) => setTaskFilterOwner(e.target.value)} className="px-2.5 py-1 border border-slate-200 rounded-lg bg-white">
                  <option value="all">Todos os responsáveis</option>
                  {uniqueAssignees.map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>

              <div className="flex gap-3 overflow-x-auto pb-2">
                {KANBAN_TASK_COLS.map((col) => {
                  const colTasks = filteredTasks.filter((t) => t.status === col);
                  return (
                    <div key={col} className="w-64 shrink-0 bg-slate-100/70 border border-slate-200 rounded-xl p-2.5 space-y-2">
                      <div className="flex items-center justify-between px-1">
                        <span className="text-xs font-semibold text-slate-700">{BRAIN_TASK_STATUS_LABELS[col]}</span>
                        <span className="text-[11px] font-mono text-slate-400">{colTasks.length}</span>
                      </div>
                      {colTasks.map((t: BrainTask) => (
                        <div key={t.id} className="bg-white border border-slate-200 rounded-lg p-3 space-y-2 text-xs">
                          <div className="font-semibold text-slate-900">{t.title}</div>
                          <div className="text-[10px] text-slate-500 flex items-center justify-between">
                            <span>{t.assigneeName || 'Sem dono'}</span>
                            <span className="font-mono">{BRAIN_TASK_PRIORITY_LABELS[t.priority]}</span>
                          </div>
                          {t.dueDate && (
                            <div className="text-[10px] font-mono text-slate-400">Prazo: {t.dueDate}</div>
                          )}
                          <div className="flex items-center gap-1 pt-1">
                            <select
                              value={t.status}
                              onChange={async (e) => {
                                await updateBrainTaskApi(t.id, { status: e.target.value as BrainTaskStatus });
                                await onRefresh('Status da tarefa atualizado.');
                              }}
                              className="flex-1 text-[10px] border border-slate-200 rounded px-1 py-0.5 bg-white"
                            >
                              {KANBAN_TASK_COLS.map((s) => (
                                <option key={s} value={s}>{BRAIN_TASK_STATUS_LABELS[s]}</option>
                              ))}
                            </select>
                            {onOpenOrCreateTaskSubfunnel && (
                              <button
                                type="button"
                                onClick={() => onOpenOrCreateTaskSubfunnel(t)}
                                title={t.childFunnelId ? 'Abrir subfunil da tarefa' : 'Criar subfunil para esta tarefa'}
                                className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold inline-flex items-center gap-0.5 cursor-pointer shrink-0 ${
                                  t.childFunnelId
                                    ? 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                                    : 'border-slate-200 bg-white text-slate-500 hover:text-indigo-700 hover:border-indigo-300'
                                }`}
                              >
                                <Layers className="w-2.5 h-2.5" />
                                {t.childFunnelId ? 'Funil' : '+'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteBrainTaskApi(t.id);
                                await onRefresh('Tarefa removida.');
                              }}
                              className="p-1 text-slate-300 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'goals' && (
            <div className="space-y-5 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-[11px] text-slate-500">Custos Diretos Registrados</div>
                  <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">{formatBRL(totalCostDirect)}</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-[11px] text-slate-500">Custos Mensais Recorrentes</div>
                  <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">{formatBRL(totalCostMonthly)}/mês</div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-6 gap-2">
                <input value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} placeholder="Nome da Meta / OKR" className="md:col-span-2 px-2.5 py-1.5 border border-slate-200 rounded-lg" />
                <input value={goalMetric} onChange={(e) => setGoalMetric(e.target.value)} placeholder="Indicador" className="px-2.5 py-1.5 border border-slate-200 rounded-lg" />
                <input type="number" value={goalCurrent} onChange={(e) => setGoalCurrent(Number(e.target.value))} placeholder="Atual" className="px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono" />
                <input type="number" value={goalTarget} onChange={(e) => setGoalTarget(Number(e.target.value))} placeholder="Meta" className="px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono" />
                <button
                  type="button"
                  onClick={async () => {
                    if (!goalTitle.trim()) return;
                    await upsertBrainGoalApi({
                      title: goalTitle.trim(),
                      metricName: goalMetric,
                      currentValue: goalCurrent,
                      targetValue: goalTarget,
                      unit: goalUnit,
                    });
                    setGoalTitle('');
                    await onRefresh('Meta adicionada.');
                  }}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold cursor-pointer"
                >
                  + Meta
                </button>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                <span>Unidade:</span>
                {(['BRL', '%', 'count', 'x'] as const).map((u) => (
                  <button key={u} type="button" onClick={() => setGoalUnit(u)} className={`px-2 py-0.5 rounded border cursor-pointer ${goalUnit === u ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-slate-200'}`}>
                    {u}
                  </button>
                ))}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                {brain.goals.map((g) => {
                  const pct = g.targetValue > 0 ? Math.min(100, Math.round((g.currentValue / g.targetValue) * 100)) : 0;
                  return (
                    <div key={g.id} className="p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-900">{g.title}</div>
                          <div className="text-[11px] text-slate-500">{g.metricName} · {g.periodLabel} · {g.ownerName}</div>
                        </div>
                        <div className="flex items-center gap-3 font-mono tabular-nums">
                          <span>
                            {g.unit === 'BRL' ? formatBRL(g.currentValue) : `${g.currentValue}${g.unit}`} /{' '}
                            {g.unit === 'BRL' ? formatBRL(g.targetValue) : `${g.targetValue}${g.unit}`} ({pct}%)
                          </span>
                          {onOpenOrCreateGoalSubfunnel && (
                            <button
                              type="button"
                              onClick={() => onOpenOrCreateGoalSubfunnel(g)}
                              title={g.childFunnelId ? 'Abrir subfunil da meta' : 'Criar subfunil para esta meta'}
                              className={`px-2 py-1 rounded-lg border text-[11px] font-sans font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                                g.childFunnelId
                                  ? 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                                  : 'border-slate-200 bg-white text-slate-600 hover:text-indigo-700 hover:border-indigo-300'
                              }`}
                            >
                              <Layers className="w-3 h-3" />
                              {g.childFunnelId ? 'Subfunil' : '+ Subfunil'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteBrainGoalApi(g.id);
                              await onRefresh('Meta removida.');
                            }}
                            className="text-slate-300 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className={`h-full rounded-full ${pct >= 90 ? 'bg-emerald-500' : pct >= 60 ? 'bg-blue-500' : 'bg-amber-500'}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'templates' && (
            <div className="space-y-4 text-xs">
              <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-4 gap-2">
                <input value={tplName} onChange={(e) => setTplName(e.target.value)} placeholder="Nome do novo template" className="px-2.5 py-1.5 border border-slate-200 rounded-lg" />
                <select value={tplKind} onChange={(e) => setTplKind(e.target.value as BrainItemKind)} className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white">
                  {Object.entries(BRAIN_ITEM_KIND_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
                <input value={tplDesc} onChange={(e) => setTplDesc(e.target.value)} placeholder="Descrição curta" className="px-2.5 py-1.5 border border-slate-200 rounded-lg" />
                <button
                  type="button"
                  onClick={async () => {
                    if (!tplName.trim()) return;
                    await createBrainTemplateApi({
                      name: tplName.trim(),
                      kind: tplKind,
                      description: tplDesc.trim(),
                      defaultTags: [],
                      defaultBlocks: [{ id: `blk-${Date.now()}`, type: 'heading', content: 'Seção Principal' }, { id: `blk-${Date.now() + 1}`, type: 'text', content: '' }],
                      defaultCustomFields: [],
                    });
                    setTplName('');
                    setTplDesc('');
                    await onRefresh('Template criado.');
                  }}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold cursor-pointer"
                >
                  + Criar Molde
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {brain.templates.map((tpl) => (
                  <div key={tpl.id} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3">
                    <div>
                      <div className="text-[10px] text-slate-400">{BRAIN_ITEM_KIND_LABELS[tpl.kind]}</div>
                      <div className="text-sm font-semibold text-slate-900 mt-0.5">{tpl.name}</div>
                      <p className="text-[11px] text-slate-500 mt-1">{tpl.description}</p>
                    </div>
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await createBrainItemApi({
                            kind: tpl.kind,
                            title: `${tpl.name} · Novo`,
                            templateId: tpl.id,
                          });
                          await onRefresh('Criado a partir do template.');
                          onOpenItem(res.item);
                        }}
                        className="px-3 py-1.5 bg-slate-900 text-white rounded-lg font-medium cursor-pointer"
                      >
                        Usar este molde
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteBrainTemplateApi(tpl.id);
                          await onRefresh('Template removido.');
                        }}
                        className="text-slate-300 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'automation' && <BrainAutomationPanel brain={brain} brands={brands} onRefresh={onRefresh} />}
          {tab === 'governance' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl space-y-3">
              <div className="flex items-center gap-2.5 text-slate-900">
                <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0" />
                <h2 className="text-sm font-semibold">
                  Contas de Equipe e Backups agora ficam centralizados em Operação
                </h2>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Para evitar duplicidade, o cadastro e edição de usuários com login, permissões por empresa/marca/funil e backups automáticos ficam em um único lugar: na aba <strong>Operação</strong> (no rodapé da barra lateral esquerda).
              </p>
              {onGoToOperation && (
                <button
                  type="button"
                  onClick={onGoToOperation}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer transition-colors"
                >
                  Abrir Operação → Acesso & Backups
                </button>
              )}
            </div>
          )}
          {tab === 'ai' && <BrainAiPanel brands={brands} onRefresh={onRefresh} />}
        </div>
      </div>
    </div>
  );
}
