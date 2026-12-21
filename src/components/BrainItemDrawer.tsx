import { useEffect, useState, type ChangeEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  History,
  Layers,
  Link2,
  MessageSquare,
  Paperclip,
  Play,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  addBrainCommentApi,
  cloneBrainItemApi,
  createBrainLinkApi,
  decideBrainItemApprovalApi,
  deleteBrainAttachmentApi,
  deleteBrainItemApi,
  deleteBrainLinkApi,
  promoteBrainIdeaApi,
  restoreBrainItemVersionApi,
  runPlaybookIntoTasksApi,
  updateBrainItemApi,
  uploadBrainAttachmentApi,
} from '../lib/brainApi.ts';
import {
  BRAIN_ENTITY_TYPE_LABELS,
  BRAIN_ITEM_KIND_LABELS,
  BRAIN_ITEM_STATUS_LABELS,
  BRAIN_LINK_RELATION_LABELS,
  type BrainBlock,
  type BrainComment,
  type BrainCustomField,
  type BrainEntityType,
  type BrainItem,
  type BrainItemKind,
  type BrainItemStatus,
  type BrainLink,
  type BrainLinkRelation,
} from '../shared/brainTypes.ts';
import type { BrandRecord, CompanyRecord, Funnel, ProductRecord } from '../shared/types.ts';

interface BrainItemDrawerProps {
  item: BrainItem | null;
  allItems: BrainItem[];
  links: BrainLink[];
  comments: BrainComment[];
  companies: CompanyRecord[];
  brands: BrandRecord[];
  products: ProductRecord[];
  funnels: Funnel[];
  onClose: () => void;
  onRefresh: (message?: string) => Promise<void>;
  onSelectItem: (item: BrainItem) => void;
  onOpenOrCreateSubfunnel?: (item: BrainItem) => void;
}

type DrawerTab = 'content' | 'links' | 'versions' | 'comments';

function newBlock(type: BrainBlock['type']): BrainBlock {
  const id = `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  if (type === 'heading') return { id, type: 'heading', content: 'Novo título' };
  if (type === 'quote') return { id, type: 'quote', content: '' };
  if (type === 'link') return { id, type: 'link', label: 'Referência', url: 'https://' };
  if (type === 'metric') return { id, type: 'metric', label: 'Indicador', value: '0' };
  if (type === 'checklist') {
    return { id, type: 'checklist', title: 'Checklist', items: [{ id: `ck-${Date.now()}`, text: 'Novo item', done: false }] };
  }
  if (type === 'table') {
    return { id, type: 'table', title: 'Tabela', headers: ['Coluna A', 'Coluna B'], rows: [['', '']] };
  }
  return { id, type: 'text', content: '' };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function BrainItemDrawer({
  item,
  allItems,
  links,
  comments,
  companies,
  brands,
  products,
  funnels,
  onClose,
  onRefresh,
  onSelectItem,
  onOpenOrCreateSubfunnel,
}: BrainItemDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>('content');
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<BrainItemKind>('document');
  const [customTypeLabel, setCustomTypeLabel] = useState('');
  const [summary, setSummary] = useState('');
  const [status, setStatus] = useState<BrainItemStatus>('rascunho');
  const [tagsText, setTagsText] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [companyId, setCompanyId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [productId, setProductId] = useState('');
  const [funnelId, setFunnelId] = useState('');
  const [nodeId, setNodeId] = useState('');
  const [costDirect, setCostDirect] = useState(0);
  const [costMonthly, setCostMonthly] = useState(0);
  const [blocks, setBlocks] = useState<BrainBlock[]>([]);
  const [customFields, setCustomFields] = useState<BrainCustomField[]>([]);
  const [impact, setImpact] = useState(6);
  const [effort, setEffort] = useState(4);
  const [confidence, setConfidence] = useState(6);
  const [rationale, setRationale] = useState('');
  const [alternatives, setAlternatives] = useState('');
  const [expectedImpact, setExpectedImpact] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Links state
  const [newLinkTargetId, setNewLinkTargetId] = useState('');
  const [newLinkRelation, setNewLinkRelation] = useState<BrainLinkRelation>('supports');
  const [newLinkNote, setNewLinkNote] = useState('');

  // Comments & approval state
  const [commentText, setCommentText] = useState('');
  const [approvalNote, setApprovalNote] = useState('');

  useEffect(() => {
    if (!item) return;
    setTitle(item.title);
    setKind(item.kind);
    setCustomTypeLabel(item.customTypeLabel ?? '');
    setSummary(item.summary);
    setStatus(item.status);
    setTagsText(item.tags.join(', '));
    setOwnerName(item.ownerName ?? '');
    setCompanyId(item.companyId ?? '');
    setBrandId(item.brandId ?? '');
    setProductId(item.productId ?? '');
    setFunnelId(item.funnelId ?? '');
    setNodeId(item.nodeId ?? '');
    setCostDirect(item.costDirect ?? 0);
    setCostMonthly(item.costMonthly ?? 0);
    setBlocks(item.blocks ? JSON.parse(JSON.stringify(item.blocks)) : []);
    setCustomFields(item.customFields ? JSON.parse(JSON.stringify(item.customFields)) : []);
    setImpact(item.ideaScore?.impact ?? 6);
    setEffort(item.ideaScore?.effort ?? 4);
    setConfidence(item.ideaScore?.confidence ?? 6);
    setRationale(item.decisionMeta?.rationale ?? '');
    setAlternatives(item.decisionMeta?.alternatives ?? '');
    setExpectedImpact(item.decisionMeta?.expectedImpact ?? '');
    setConfirmDelete(false);
    setError(null);
  }, [item]);

  if (!item) return null;

  const selectedFunnel = funnels.find((f) => f.id === funnelId);
  const outgoing = links.filter((l) => l.sourceType === 'item' && l.sourceId === item.id);
  const incoming = links.filter((l) => l.targetType === 'item' && l.targetId === item.id);
  const itemComments = comments.filter((c) => c.targetType === 'item' && c.targetId === item.id);

  const resolveEntityTitle = (type: BrainEntityType, id: string): string => {
    if (type === 'item') return allItems.find((i) => i.id === id)?.title ?? id;
    if (type === 'funnel') return funnels.find((f) => f.id === id)?.name ?? id;
    if (type === 'brand') return brands.find((b) => b.id === id)?.name ?? id;
    if (type === 'company') return companies.find((c) => c.id === id)?.name ?? id;
    if (type === 'product') return products.find((p) => p.id === id)?.name ?? id;
    return id;
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await updateBrainItemApi(item.id, {
        title: title.trim() || item.title,
        kind,
        customTypeLabel: customTypeLabel.trim() || undefined,
        summary,
        status,
        tags: tagsText.split(',').map((t) => t.trim()).filter(Boolean),
        ownerName: ownerName.trim() || 'Operador Principal',
        companyId: companyId || undefined,
        brandId: brandId || undefined,
        productId: productId || undefined,
        funnelId: funnelId || undefined,
        nodeId: nodeId || undefined,
        costDirect: Number(costDirect) || 0,
        costMonthly: Number(costMonthly) || 0,
        blocks,
        customFields: customFields.filter((f) => f.key.trim()),
        ideaScore: kind === 'idea' ? { impact, effort, confidence } : undefined,
        decisionMeta:
          kind === 'decision'
            ? { rationale, alternatives, expectedImpact, reviewDate: item.decisionMeta?.reviewDate }
            : item.decisionMeta,
        recordVersion: true,
      });
      await onRefresh('Alterações salvas (nova versão registrada).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result ?? '');
          resolve(result.includes(',') ? result.split(',')[1] : result);
        };
        reader.onerror = () => reject(new Error('Falha ao ler arquivo.'));
        reader.readAsDataURL(file);
      });
      await uploadBrainAttachmentApi(item.id, {
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        contentBase64: base64,
      });
      await onRefresh(`Arquivo "${file.name}" anexado com segurança.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro no upload.');
    } finally {
      e.target.value = '';
    }
  };

  const handleAddLink = async () => {
    if (!newLinkTargetId) return;
    try {
      await createBrainLinkApi({
        sourceType: 'item',
        sourceId: item.id,
        targetType: 'item',
        targetId: newLinkTargetId,
        relation: newLinkRelation,
        note: newLinkNote,
      });
      setNewLinkTargetId('');
      setNewLinkNote('');
      await onRefresh('Vínculo bidirecional criado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao vincular.');
    }
  };

  const handleComment = async () => {
    if (!commentText.trim()) return;
    try {
      await addBrainCommentApi({
        targetType: 'item',
        targetId: item.id,
        authorName: ownerName || 'Operador Principal',
        content: commentText.trim(),
      });
      setCommentText('');
      await onRefresh('Comentário adicionado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao comentar.');
    }
  };

  const updateBlock = (idx: number, next: BrainBlock) => {
    setBlocks((prev) => prev.map((b, i) => (i === idx ? next : b)));
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/35 flex justify-end" onClick={onClose}>
      <aside
        className="w-full max-w-2xl bg-white h-full border-l border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <header className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as BrainItemKind)}
              className="text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-slate-700"
            >
              {Object.entries(BRAIN_ITEM_KIND_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as BrainItemStatus)}
              className="text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-slate-700"
            >
              {Object.entries(BRAIN_ITEM_STATUS_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenOrCreateSubfunnel && (
              <button
                type="button"
                onClick={() => onOpenOrCreateSubfunnel(item)}
                title={item.childFunnelId ? 'Abrir subfunil vinculado' : 'Criar subfunil para este item'}
                className="px-2.5 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded-lg inline-flex items-center gap-1 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{item.childFunnelId ? 'Subfunil' : '+ Subfunil'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                const res = await cloneBrainItemApi(item.id);
                await onRefresh('Item clonado com vínculo de origem.');
                onSelectItem(res.item);
              }}
              title="Clonar / adaptar para outra marca"
              className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              <Copy className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Tabs */}
        <div className="px-5 border-b border-slate-200 flex items-center gap-4 text-xs shrink-0 overflow-x-auto">
          {[
            { id: 'content', label: 'Conteúdo & Blocos' },
            { id: 'links', label: `Vínculos (${outgoing.length + incoming.length})` },
            { id: 'versions', label: `Versões (${item.versions.length})` },
            { id: 'comments', label: `Aprovação & Chat (${itemComments.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as DrawerTab)}
              className={`py-2.5 border-b-2 font-medium whitespace-nowrap cursor-pointer ${
                tab === t.id
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {error && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-700">
              {error}
            </div>
          )}

          {tab === 'content' && (
            <>
              <div className="space-y-3">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full text-lg font-semibold text-slate-900 border-b border-slate-200 pb-1.5 outline-none focus:border-blue-500"
                  placeholder="Título do registro"
                />
                <textarea
                  rows={2}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Resumo executivo / contexto rápido..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-blue-500 resize-none"
                />
              </div>

              {/* Action shortcuts for special kinds */}
              {kind === 'idea' && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800">Pontuação da Ideia</span>
                    <span className="font-mono tabular-nums font-semibold text-blue-700">
                      Score {((impact * confidence) / Math.max(1, effort)).toFixed(1)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500">Impacto (1-10)</span>
                      <input type="number" min={1} max={10} value={impact} onChange={(e) => setImpact(Number(e.target.value))} className="w-full px-2 py-1 border border-slate-200 rounded bg-white font-mono" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500">Esforço (1-10)</span>
                      <input type="number" min={1} max={10} value={effort} onChange={(e) => setEffort(Number(e.target.value))} className="w-full px-2 py-1 border border-slate-200 rounded bg-white font-mono" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500">Confiança (1-10)</span>
                      <input type="number" min={1} max={10} value={confidence} onChange={(e) => setConfidence(Number(e.target.value))} className="w-full px-2 py-1 border border-slate-200 rounded bg-white font-mono" />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {(['task', 'asset', 'decision'] as const).map((target) => (
                      <button
                        key={target}
                        type="button"
                        onClick={async () => {
                          await promoteBrainIdeaApi(item.id, target);
                          await onRefresh(`Ideia promovida para ${target === 'task' ? 'Tarefa' : target === 'decision' ? 'Decisão' : 'Ativo'}.`);
                        }}
                        className="px-2.5 py-1 bg-white border border-slate-200 hover:bg-blue-50 hover:border-blue-300 rounded-lg font-medium text-slate-700 cursor-pointer"
                      >
                        Promover para {target === 'task' ? 'Tarefa' : target === 'decision' ? 'Decisão' : 'Ativo'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {kind === 'playbook' && (
                <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-blue-900">Playbook / SOP Executável</div>
                    <div className="text-[11px] text-blue-700">
                      Transforma cada item de checklist abaixo em uma tarefa real atribuída.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await runPlaybookIntoTasksApi(item.id, {
                          assigneeName: ownerName || 'Operador Principal',
                          funnelId: funnelId || undefined,
                          nodeId: nodeId || undefined,
                        });
                        await onRefresh(`${res.tasks.length} tarefa(s) criada(s) a partir do playbook.`);
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Erro ao executar playbook.');
                      }
                    }}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Gerar Tarefas
                  </button>
                </div>
              )}

              {kind === 'decision' && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                  <div className="font-semibold text-slate-800">Memória da Decisão</div>
                  <textarea rows={2} value={rationale} onChange={(e) => setRationale(e.target.value)} placeholder="Por que decidimos assim?" className="w-full px-2.5 py-1.5 border border-slate-200 rounded bg-white" />
                  <textarea rows={2} value={alternatives} onChange={(e) => setAlternatives(e.target.value)} placeholder="Alternativas descartadas..." className="w-full px-2.5 py-1.5 border border-slate-200 rounded bg-white" />
                  <input type="text" value={expectedImpact} onChange={(e) => setExpectedImpact(e.target.value)} placeholder="Impacto esperado" className="w-full px-2.5 py-1.5 border border-slate-200 rounded bg-white" />
                </div>
              )}

              {/* Context Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input type="text" value={customTypeLabel} onChange={(e) => setCustomTypeLabel(e.target.value)} placeholder="Tipo livre (ex.: Roteiro, Proposta, Contrato...)" className="px-2.5 py-1.5 border border-slate-200 rounded-lg" />
                <input type="text" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Responsável" className="px-2.5 py-1.5 border border-slate-200 rounded-lg" />
                <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white">
                  <option value="">Empresa (Opcional)</option>
                  {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <select value={brandId} onChange={(e) => setBrandId(e.target.value)} className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white">
                  <option value="">Marca (Opcional)</option>
                  {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
                <select value={productId} onChange={(e) => setProductId(e.target.value)} className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white">
                  <option value="">Produto (Opcional)</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <select value={funnelId} onChange={(e) => { setFunnelId(e.target.value); setNodeId(''); }} className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white">
                  <option value="">Funil (Opcional)</option>
                  {funnels.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
                {selectedFunnel && (
                  <select value={nodeId} onChange={(e) => setNodeId(e.target.value)} className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white sm:col-span-2">
                    <option value="">Etapa do funil (Opcional)</option>
                    {selectedFunnel.nodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
                  </select>
                )}
                <input type="text" value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="Tags separadas por vírgula" className="px-2.5 py-1.5 border border-slate-200 rounded-lg sm:col-span-2" />
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-500">Custo direto (R$)</span>
                  <input type="number" value={costDirect} onChange={(e) => setCostDirect(Number(e.target.value))} className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono" />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-500">Custo mensal (R$)</span>
                  <input type="number" value={costMonthly} onChange={(e) => setCostMonthly(Number(e.target.value))} className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono" />
                </label>
              </div>

              {/* Modular Knowledge Blocks */}
              <div className="space-y-3 border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="font-semibold text-slate-900">Blocos Modulares</span>
                  <div className="flex flex-wrap gap-1">
                    {([
                      ['heading', 'Título'],
                      ['text', 'Texto'],
                      ['checklist', 'Checklist'],
                      ['table', 'Tabela'],
                      ['link', 'Link'],
                      ['quote', 'Citação'],
                      ['metric', 'Métrica'],
                    ] as Array<[BrainBlock['type'], string]>).map(([t, label]) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setBlocks((prev) => [...prev, newBlock(t)])}
                        className="px-2 py-1 text-[11px] bg-slate-100 hover:bg-slate-200 rounded text-slate-700 cursor-pointer flex items-center gap-0.5"
                      >
                        <Plus className="w-3 h-3" />
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {blocks.length === 0 ? (
                  <div className="text-slate-400 py-4 text-center border border-dashed border-slate-200 rounded-lg">
                    Adicione blocos livres (texto, checklist, tabela, link, métrica...) acima.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {blocks.map((blk, idx) => (
                      <div key={blk.id} className="border border-slate-200 rounded-lg p-3 bg-white space-y-2">
                        <div className="flex items-center justify-between text-[10px] uppercase tracking-wide text-slate-400">
                          <span>{blk.type}</span>
                          <button
                            type="button"
                            onClick={() => setBlocks((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {blk.type === 'heading' && (
                          <input
                            type="text"
                            value={blk.content}
                            onChange={(e) => updateBlock(idx, { ...blk, content: e.target.value })}
                            className="w-full font-semibold text-sm text-slate-900 outline-none"
                          />
                        )}
                        {blk.type === 'text' && (
                          <textarea
                            rows={3}
                            value={blk.content}
                            onChange={(e) => updateBlock(idx, { ...blk, content: e.target.value })}
                            className="w-full text-xs text-slate-700 outline-none resize-y"
                            placeholder="Escreva livremente..."
                          />
                        )}
                        {blk.type === 'quote' && (
                          <textarea
                            rows={2}
                            value={blk.content}
                            onChange={(e) => updateBlock(idx, { ...blk, content: e.target.value })}
                            className="w-full italic text-slate-600 bg-slate-50 px-2.5 py-1.5 rounded outline-none"
                            placeholder="Citação, regra ou evidência..."
                          />
                        )}
                        {blk.type === 'link' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={blk.label}
                              onChange={(e) => updateBlock(idx, { ...blk, label: e.target.value })}
                              placeholder="Rótulo"
                              className="px-2 py-1 border border-slate-200 rounded"
                            />
                            <div className="flex gap-1">
                              <input
                                type="url"
                                value={blk.url}
                                onChange={(e) => updateBlock(idx, { ...blk, url: e.target.value })}
                                placeholder="https://..."
                                className="flex-1 px-2 py-1 border border-slate-200 rounded"
                              />
                              {blk.url.startsWith('http') && (
                                <a href={blk.url} target="_blank" rel="noreferrer" className="p-1.5 border border-slate-200 rounded text-slate-600 hover:bg-slate-50">
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                          </div>
                        )}
                        {blk.type === 'metric' && (
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={blk.label}
                              onChange={(e) => updateBlock(idx, { ...blk, label: e.target.value })}
                              placeholder="Métrica"
                              className="px-2 py-1 border border-slate-200 rounded"
                            />
                            <input
                              type="text"
                              value={blk.value}
                              onChange={(e) => updateBlock(idx, { ...blk, value: e.target.value })}
                              placeholder="Valor"
                              className="px-2 py-1 border border-slate-200 rounded font-mono"
                            />
                          </div>
                        )}
                        {blk.type === 'checklist' && (
                          <div className="space-y-1.5">
                            {blk.items.map((ck, ci) => (
                              <div key={ck.id} className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={ck.done}
                                  onChange={(e) =>
                                    updateBlock(idx, {
                                      ...blk,
                                      items: blk.items.map((c, j) => (j === ci ? { ...c, done: e.target.checked } : c)),
                                    })
                                  }
                                />
                                <input
                                  type="text"
                                  value={ck.text}
                                  onChange={(e) =>
                                    updateBlock(idx, {
                                      ...blk,
                                      items: blk.items.map((c, j) => (j === ci ? { ...c, text: e.target.value } : c)),
                                    })
                                  }
                                  className={`flex-1 outline-none ${ck.done ? 'line-through text-slate-400' : 'text-slate-800'}`}
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateBlock(idx, { ...blk, items: blk.items.filter((_, j) => j !== ci) })
                                  }
                                  className="text-slate-300 hover:text-rose-500 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ))}
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(idx, {
                                  ...blk,
                                  items: [...blk.items, { id: `ck-${Date.now()}`, text: '', done: false }],
                                })
                              }
                              className="text-[11px] text-blue-600 hover:underline cursor-pointer"
                            >
                              + Adicionar passo
                            </button>
                          </div>
                        )}
                        {blk.type === 'table' && (
                          <div className="space-y-1.5 overflow-x-auto">
                            <table className="w-full text-[11px] border-collapse">
                              <thead>
                                <tr>
                                  {blk.headers.map((h, hi) => (
                                    <th key={hi} className="border border-slate-200 bg-slate-50 p-1">
                                      <input
                                        type="text"
                                        value={h}
                                        onChange={(e) =>
                                          updateBlock(idx, {
                                            ...blk,
                                            headers: blk.headers.map((x, j) => (j === hi ? e.target.value : x)),
                                          })
                                        }
                                        className="w-full bg-transparent font-semibold outline-none"
                                      />
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {blk.rows.map((row, ri) => (
                                  <tr key={ri}>
                                    {row.map((cell, ci) => (
                                      <td key={ci} className="border border-slate-200 p-1">
                                        <input
                                          type="text"
                                          value={cell}
                                          onChange={(e) =>
                                            updateBlock(idx, {
                                              ...blk,
                                              rows: blk.rows.map((r, rj) =>
                                                rj === ri ? r.map((c, cj) => (cj === ci ? e.target.value : c)) : r,
                                              ),
                                            })
                                          }
                                          className="w-full bg-transparent outline-none"
                                        />
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(idx, {
                                  ...blk,
                                  rows: [...blk.rows, blk.headers.map(() => '')],
                                })
                              }
                              className="text-[11px] text-blue-600 hover:underline cursor-pointer"
                            >
                              + Adicionar linha
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Custom Fields */}
              <div className="space-y-2 border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">Campos Personalizados</span>
                  <button
                    type="button"
                    onClick={() => setCustomFields((prev) => [...prev, { key: '', value: '' }])}
                    className="text-[11px] text-blue-600 hover:underline cursor-pointer"
                  >
                    + Campo
                  </button>
                </div>
                {customFields.map((cf, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={cf.key}
                      onChange={(e) =>
                        setCustomFields((prev) => prev.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)))
                      }
                      placeholder="Nome do campo"
                      className="w-1/3 px-2 py-1 border border-slate-200 rounded"
                    />
                    <input
                      type="text"
                      value={cf.value}
                      onChange={(e) =>
                        setCustomFields((prev) => prev.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))
                      }
                      placeholder="Valor"
                      className="flex-1 px-2 py-1 border border-slate-200 rounded"
                    />
                    <button
                      type="button"
                      onClick={() => setCustomFields((prev) => prev.filter((_, j) => j !== i))}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Real File Attachments */}
              <div className="space-y-2 border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-slate-500" />
                    Anexos & Arquivos ({item.attachments.length})
                  </span>
                  <label className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded text-[11px] font-medium text-slate-700 cursor-pointer">
                    Enviar Arquivo
                    <input type="file" onChange={handleUpload} className="hidden" />
                  </label>
                </div>
                {item.attachments.length === 0 ? (
                  <div className="text-[11px] text-slate-400">
                    PDFs, imagens, documentos, planilhas ou apresentações (máx. 10 MB).
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {item.attachments.map((att) => (
                      <div key={att.id} className="px-3 py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-800 truncate">{att.fileName}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {formatBytes(att.sizeBytes)} · {att.uploadedBy}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <a
                            href={`/api/v1/brain/items/${item.id}/attachments/${att.id}/download`}
                            className="p-1.5 text-slate-600 hover:bg-slate-100 rounded"
                            title="Baixar arquivo"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteBrainAttachmentApi(item.id, att.id);
                              await onRefresh('Anexo removido.');
                            }}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Safe inline delete confirmation */}
              <div className="border-t border-slate-200 pt-4 flex items-center justify-between">
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="text-xs text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Excluir registro
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-rose-700 font-medium">Confirmar exclusão?</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteBrainItemApi(item.id);
                        await onRefresh('Registro removido.');
                        onClose();
                      }}
                      className="px-2.5 py-1 bg-rose-600 text-white rounded font-semibold cursor-pointer"
                    >
                      Excluir agora
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-2.5 py-1 border border-slate-200 rounded cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'links' && (
            <div className="space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5" />
                  Conectar a outro item do Cérebro
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select value={newLinkRelation} onChange={(e) => setNewLinkRelation(e.target.value as BrainLinkRelation)} className="px-2 py-1.5 border border-slate-200 rounded bg-white">
                    {Object.entries(BRAIN_LINK_RELATION_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>{lbl}</option>
                    ))}
                  </select>
                  <select value={newLinkTargetId} onChange={(e) => setNewLinkTargetId(e.target.value)} className="px-2 py-1.5 border border-slate-200 rounded bg-white">
                    <option value="">Escolher item...</option>
                    {allItems.filter((i) => i.id !== item.id).map((i) => (
                      <option key={i.id} value={i.id}>{i.title}</option>
                    ))}
                  </select>
                </div>
                <div className="flex gap-2">
                  <input type="text" value={newLinkNote} onChange={(e) => setNewLinkNote(e.target.value)} placeholder="Motivo do vínculo (opcional)" className="flex-1 px-2 py-1.5 border border-slate-200 rounded bg-white" />
                  <button type="button" onClick={handleAddLink} className="px-3 py-1.5 bg-slate-900 text-white rounded font-medium cursor-pointer">
                    Vincular
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-semibold text-slate-700">Relações de saída ({outgoing.length})</div>
                {outgoing.length === 0 ? (
                  <div className="text-slate-400">Nenhuma relação criada a partir deste item.</div>
                ) : (
                  outgoing.map((l) => (
                    <div key={l.id} className="p-2.5 border border-slate-200 rounded-lg flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[10px] text-slate-500">
                          {BRAIN_LINK_RELATION_LABELS[l.relation]} → {BRAIN_ENTITY_TYPE_LABELS[l.targetType]}
                        </div>
                        <div className="font-medium text-slate-900 truncate">{resolveEntityTitle(l.targetType, l.targetId)}</div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteBrainLinkApi(l.id);
                          await onRefresh('Vínculo removido.');
                        }}
                        className="text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <div className="font-semibold text-slate-700">Onde isto é usado / Backlinks ({incoming.length})</div>
                {incoming.length === 0 ? (
                  <div className="text-slate-400">Nenhum outro registro aponta para este item ainda.</div>
                ) : (
                  incoming.map((l) => (
                    <div key={l.id} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                      <div className="text-[10px] text-slate-500">
                        {BRAIN_ENTITY_TYPE_LABELS[l.sourceType]} · {BRAIN_LINK_RELATION_LABELS[l.relation]}
                      </div>
                      <div className="font-medium text-slate-900">{resolveEntityTitle(l.sourceType, l.sourceId)}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'versions' && (
            <div className="space-y-2.5">
              {item.versions.length === 0 ? (
                <div className="text-slate-400 py-8 text-center">
                  As versões anteriores aparecerão automaticamente toda vez que você salvar mudanças.
                </div>
              ) : (
                item.versions.map((ver) => (
                  <div key={ver.id} className="border border-slate-200 rounded-lg p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                        <History className="w-3.5 h-3.5 text-slate-400" />
                        <span>v{ver.versionNumber} · {ver.title}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                        {new Date(ver.savedAt).toLocaleString('pt-BR')} · {ver.savedBy} · {BRAIN_ITEM_STATUS_LABELS[ver.status]}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await restoreBrainItemVersionApi(item.id, ver.id);
                        await onRefresh(`Versão v${ver.versionNumber} restaurada.`);
                      }}
                      className="px-2.5 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1 text-[11px] font-medium cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Restaurar
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'comments' && (
            <div className="space-y-4">
              {/* Formal Approval Controls */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    Aprovação Formal
                  </span>
                  <span className="text-[11px] font-medium text-slate-500">
                    {item.approvalStatus === 'approved'
                      ? `Aprovado${item.approvedBy ? ` por ${item.approvedBy}` : ''}`
                      : item.approvalStatus === 'pending'
                        ? 'Aguardando aprovação'
                        : item.approvalStatus === 'rejected'
                          ? 'Ajustes solicitados'
                          : 'Não solicitado'}
                  </span>
                </div>
                <input
                  type="text"
                  value={approvalNote}
                  onChange={(e) => setApprovalNote(e.target.value)}
                  placeholder="Observação da aprovação ou revisão (opcional)"
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded bg-white"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await decideBrainItemApprovalApi(item.id, 'request', ownerName || 'Operador Principal', approvalNote);
                      setApprovalNote('');
                      await onRefresh('Item enviado para aprovação.');
                    }}
                    className="px-2.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg font-medium cursor-pointer"
                  >
                    Solicitar Revisão
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await decideBrainItemApprovalApi(item.id, 'approve', ownerName || 'Operador Principal', approvalNote);
                      setApprovalNote('');
                      await onRefresh('Item aprovado formalmente.');
                    }}
                    className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Aprovar
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await decideBrainItemApprovalApi(item.id, 'reject', ownerName || 'Operador Principal', approvalNote);
                      setApprovalNote('');
                      await onRefresh('Item devolvido para ajustes.');
                    }}
                    className="px-2.5 py-1.5 bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 rounded-lg font-medium cursor-pointer"
                  >
                    Pedir Ajustes
                  </button>
                </div>
              </div>

              {/* Contextual Comments */}
              <div className="space-y-2">
                <div className="font-semibold text-slate-700 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5" />
                  Comentários Contextuais
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleComment()}
                    placeholder="Escreva um comentário ou use @nome para mencionar..."
                    className="flex-1 px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={handleComment}
                    className="px-3 py-2 bg-slate-900 text-white rounded-lg flex items-center gap-1 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="space-y-2 pt-1">
                  {itemComments.length === 0 ? (
                    <div className="text-slate-400">Nenhum comentário ainda.</div>
                  ) : (
                    itemComments.map((c) => (
                      <div key={c.id} className="p-2.5 border border-slate-200 rounded-lg bg-white">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-slate-900">{c.authorName}</span>
                          <span className="text-slate-400 font-mono tabular-nums">
                            {new Date(c.createdAt).toLocaleString('pt-BR')}
                          </span>
                        </div>
                        <div className="text-slate-700 mt-1 whitespace-pre-wrap">{c.content}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
