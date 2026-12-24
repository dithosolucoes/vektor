import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  GitBranch,
  Image as ImageIcon,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  computeExecutiveOverview,
  createEmptyExecutiveBrief,
} from '../shared/executiveBrief.ts';
import { formatMoney } from '../shared/presentationReport.ts';
import type { PublicShareAssetMeta, ShareReviewEntry } from '../shared/shareTypes.ts';
import {
  FUNNEL_EXECUTIVE_STATUS_LABELS,
  NODE_CONFIDENCE_LABELS,
  type ExecutivePriorityItem,
  type Funnel,
  type FunnelExecutiveBrief,
  type FunnelExecutiveStatus,
  type NodeConfidenceLevel,
} from '../shared/types.ts';
import { getPublicShareAssetUrl } from '../lib/shareLinksApi.ts';
import { generateExecutiveBriefDraftApi } from '../lib/executiveBriefApi.ts';

interface ExecutiveSummaryViewProps {
  mode: 'workspace' | 'share';
  rootFunnel: Funnel;
  scopeFunnels: Funnel[];
  brandName?: string;
  brandColor?: string;
  showMetrics?: boolean;
  showFinancials?: boolean;
  assetsByFunnelId?: Record<string, PublicShareAssetMeta[]>;
  reviews?: Array<Omit<ShareReviewEntry, 'shareId'>>;
  shareToken?: string;
  unlockToken?: string | null;
  onSaveBrief?: (brief: FunnelExecutiveBrief) => Promise<void> | void;
  onOpenMap?: (filter?: 'all' | NodeConfidenceLevel) => void;
  onOpenList?: (filter?: 'all' | NodeConfidenceLevel) => void;
  onOpenApprovals?: () => void;
  onJumpToNode?: (funnelId: string, nodeId: string) => void;
  onOpenSubfunnel?: (funnelId: string) => void;
}

const CONFIDENCE_ORDER: NodeConfidenceLevel[] = ['fact', 'estimate', 'hypothesis', 'pending'];

const CONFIDENCE_TEXT_COLOR: Record<NodeConfidenceLevel, string> = {
  fact: 'text-emerald-700',
  estimate: 'text-blue-700',
  hypothesis: 'text-amber-700',
  pending: 'text-slate-600',
};

const CONFIDENCE_BAR_COLOR: Record<NodeConfidenceLevel, string> = {
  fact: '#059669',
  estimate: '#2563EB',
  hypothesis: '#D97706',
  pending: '#64748B',
};

export function ExecutiveSummaryView({
  mode,
  rootFunnel,
  scopeFunnels,
  brandName,
  brandColor = '#0F172A',
  showMetrics = true,
  showFinancials = true,
  assetsByFunnelId = {},
  reviews = [],
  shareToken,
  unlockToken,
  onSaveBrief,
  onOpenMap,
  onOpenList,
  onOpenApprovals,
  onJumpToNode,
  onOpenSubfunnel,
}: ExecutiveSummaryViewProps) {
  const isEditable = mode === 'workspace' && Boolean(onSaveBrief);
  const initialBrief = rootFunnel.executiveBrief ?? createEmptyExecutiveBrief();

  const [draft, setDraft] = useState<FunnelExecutiveBrief>(initialBrief);
  const [saving, setSaving] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [newFinding, setNewFinding] = useState('');
  const [newRisk, setNewRisk] = useState('');
  const [newMissing, setNewMissing] = useState('');
  const [newPriorityTitle, setNewPriorityTitle] = useState('');
  const [newPriorityOwner, setNewPriorityOwner] = useState('');
  const [newPriorityDue, setNewPriorityDue] = useState('');
  const [newPriorityImpact, setNewPriorityImpact] = useState('');

  const activeBrief = isEditable ? draft : rootFunnel.executiveBrief ?? createEmptyExecutiveBrief();

  const overview = useMemo(
    () =>
      computeExecutiveOverview({
        rootFunnel,
        scopeFunnels,
        assetsByFunnelId,
        reviews,
      }),
    [rootFunnel, scopeFunnels, assetsByFunnelId, reviews],
  );

  const currency = rootFunnel.currency ?? 'BRL';
  const accentColor = /^#[0-9a-fA-F]{6}$/.test(brandColor) ? brandColor : '#0F172A';
  const subfunnels = useMemo(
    () => scopeFunnels.filter((f) => f.id !== rootFunnel.id),
    [scopeFunnels, rootFunnel.id],
  );

  const hasContentBlocks =
    activeBrief.findings.length > 0 ||
    activeBrief.risks.length > 0 ||
    activeBrief.priorities.length > 0 ||
    activeBrief.missingInputs.length > 0 ||
    Boolean(activeBrief.headline?.trim());

  const handleSave = async () => {
    if (!onSaveBrief) return;
    setSaving(true);
    setErrorMsg(null);
    setSavedFeedback(false);
    try {
      const next: FunnelExecutiveBrief = {
        ...draft,
        updatedAt: new Date().toISOString(),
      };
      await onSaveBrief(next);
      setDraft(next);
      setSavedFeedback(true);
      setTimeout(() => setSavedFeedback(false), 2500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível salvar o resumo.');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateDraft = async () => {
    setGeneratingAi(true);
    setErrorMsg(null);
    try {
      const aiDraft = await generateExecutiveBriefDraftApi(rootFunnel.id);
      setDraft(aiDraft);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível gerar o rascunho.');
    } finally {
      setGeneratingAi(false);
    }
  };

  const addTextItem = (field: 'findings' | 'risks' | 'missingInputs', value: string, clear: () => void) => {
    const clean = value.trim();
    if (!clean) return;
    setDraft((prev) => ({
      ...prev,
      [field]: [...prev[field], clean],
      updatedAt: new Date().toISOString(),
    }));
    clear();
  };

  const removeTextItem = (field: 'findings' | 'risks' | 'missingInputs', idx: number) => {
    setDraft((prev) => ({
      ...prev,
      [field]: prev[field].filter((_, i) => i !== idx),
      updatedAt: new Date().toISOString(),
    }));
  };

  const addPriority = () => {
    const title = newPriorityTitle.trim();
    if (!title) return;
    const item: ExecutivePriorityItem = {
      id: `pr-${Date.now().toString(36)}`,
      title,
      ...(newPriorityOwner.trim() ? { owner: newPriorityOwner.trim() } : {}),
      ...(newPriorityDue.trim() ? { dueDate: newPriorityDue.trim() } : {}),
      ...(newPriorityImpact.trim() ? { impact: newPriorityImpact.trim() } : {}),
      done: false,
    };
    setDraft((prev) => ({
      ...prev,
      priorities: [...prev.priorities, item],
      updatedAt: new Date().toISOString(),
    }));
    setNewPriorityTitle('');
    setNewPriorityOwner('');
    setNewPriorityDue('');
    setNewPriorityImpact('');
  };

  const togglePriorityDone = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      priorities: prev.priorities.map((p) => (p.id === id ? { ...p, done: !p.done } : p)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const removePriority = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      priorities: prev.priorities.filter((p) => p.id !== id),
      updatedAt: new Date().toISOString(),
    }));
  };

  const totalClassified =
    overview.confidence.fact +
    overview.confidence.estimate +
    overview.confidence.hypothesis +
    overview.confidence.pending;

  return (
    <div className="flex-1 overflow-y-auto bg-[#F8FAFC] text-slate-900">
      <div className="max-w-5xl mx-auto px-5 py-8 sm:px-8 sm:py-10 space-y-8">
        {/* Executive Header */}
        <header className="pb-7 border-b border-slate-200 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 max-w-3xl space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-medium text-slate-700">
                  {brandName || 'Resumo executivo'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{FUNNEL_EXECUTIVE_STATUS_LABELS[activeBrief.projectStatus]}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {overview.nodesCount} etapas
                  {overview.subfunnelsCount > 0 ? ` em ${overview.subfunnelsCount + 1} fluxos` : ''}
                </span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight text-slate-900 leading-tight">
                {rootFunnel.name}
              </h1>

              {isEditable ? (
                <textarea
                  rows={2}
                  value={draft.headline ?? ''}
                  onChange={(e) => setDraft((prev) => ({ ...prev, headline: e.target.value }))}
                  placeholder="Escreva a frase-síntese para a diretoria (ex.: Onde está o maior ganho, o risco atual e o que precisa de decisão nesta semana)."
                  className="w-full mt-2 px-3 py-2 text-sm text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 resize-none leading-relaxed"
                />
              ) : activeBrief.headline?.trim() ? (
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                  {activeBrief.headline}
                </p>
              ) : rootFunnel.description ? (
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                  {rootFunnel.description}
                </p>
              ) : null}
            </div>

            {/* Header Actions */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isEditable ? (
                <>
                  <select
                    aria-label="Status do projeto"
                    value={draft.projectStatus}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        projectStatus: e.target.value as FunnelExecutiveStatus,
                      }))
                    }
                    className="h-9 px-3 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-800 cursor-pointer"
                  >
                    <option value="diagnostico">Em diagnóstico</option>
                    <option value="em_revisao">Em aprovação</option>
                    <option value="em_execucao">Em execução</option>
                  </select>

                  <button
                    type="button"
                    disabled={generatingAi}
                    onClick={() => void handleGenerateDraft()}
                    className="h-9 px-3.5 text-xs font-medium bg-white hover:bg-slate-50 border border-slate-200 rounded-lg text-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {generatingAi ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>Gerar rascunho IA</span>
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSave()}
                    className="h-9 px-4 text-xs font-semibold text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 hover:opacity-90"
                    style={{ backgroundColor: accentColor }}
                  >
                    {saving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : savedFeedback ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>{savedFeedback ? 'Salvo' : 'Salvar resumo'}</span>
                  </button>
                </>
              ) : (
                <>
                  {onOpenMap && (
                    <button
                      type="button"
                      onClick={() => onOpenMap('all')}
                      className="h-9 px-4 text-xs font-semibold text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90"
                      style={{ backgroundColor: accentColor }}
                    >
                      <span>Explorar mapa completo</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {onOpenApprovals && overview.unresolvedReviews.length > 0 && (
                    <button
                      type="button"
                      onClick={onOpenApprovals}
                      className="h-9 px-3.5 text-xs font-medium bg-white hover:bg-slate-50 border border-slate-200 rounded-lg text-slate-800 cursor-pointer tabular-nums"
                    >
                      Revisar pendências ({overview.unresolvedReviews.length})
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {errorMsg && (
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2">
              {errorMsg}
            </div>
          )}

          {/* Honest Numbers OR Clear Diagnostic Mode Notice */}
          {showMetrics &&
            (overview.hasRealData ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 pt-3">
                <div>
                  <div className="text-xs text-slate-500">Volume de entrada</div>
                  <div className="text-xl sm:text-2xl font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                    {overview.totals.visitors.toLocaleString('pt-BR')}
                  </div>
                </div>
                {showFinancials && (
                  <>
                    <div>
                      <div className="text-xs text-slate-500">Receita mapeada</div>
                      <div className="text-xl sm:text-2xl font-mono font-semibold text-emerald-700 tabular-nums mt-0.5">
                        {formatMoney(overview.totals.revenue, currency)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Investimento</div>
                      <div className="text-xl sm:text-2xl font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                        {formatMoney(overview.totals.cost, currency)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">
                        {overview.totals.cost > 0 ? 'ROAS / Resultado' : 'Resultado líquido'}
                      </div>
                      <div
                        className={`text-xl sm:text-2xl font-mono font-semibold tabular-nums mt-0.5 ${
                          overview.totals.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {overview.totals.cost > 0
                          ? `${overview.totals.roas.toFixed(2)}x`
                          : formatMoney(overview.totals.netProfit, currency)}
                      </div>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="rounded-xl bg-white border border-slate-200 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-slate-900">
                    Modo diagnóstico — aguardando dados internos
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Os números financeiros e de conversão ainda não foram preenchidos neste projeto. Assim que os acessos ou métricas forem liberados, os resultados aparecem aqui automaticamente.
                  </p>
                </div>
                {overview.pendingEvidence.length > 0 && (
                  <span className="text-xs font-mono font-medium text-slate-700 tabular-nums shrink-0">
                    {overview.pendingEvidence.length} etapa(s) pendente(s)
                  </span>
                )}
              </div>
            ))}
        </header>

        {/* Confidence Breakdown Bar (Fato / Estimativa / Hipótese / Pendente) */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              Grau de certeza do diagnóstico
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {totalClassified > 0
                ? `${totalClassified} de ${overview.confidence.total} etapas classificadas`
                : 'Classifique etapas no canvas para separar fato de hipótese'}
            </span>
          </div>

          {totalClassified > 0 && (
            <div className="h-2 w-full rounded-full overflow-hidden bg-slate-200 flex">
              {CONFIDENCE_ORDER.map((lvl) => {
                const count = overview.confidence[lvl];
                if (count === 0) return null;
                const pct = (count / overview.confidence.total) * 100;
                return (
                  <div
                    key={lvl}
                    style={{ width: `${pct}%`, backgroundColor: CONFIDENCE_BAR_COLOR[lvl] }}
                    title={`${NODE_CONFIDENCE_LABELS[lvl]}: ${count}`}
                  />
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {CONFIDENCE_ORDER.map((lvl) => {
              const count = overview.confidence[lvl];
              const canJump = Boolean(onOpenList || onOpenMap) && count > 0;
              return (
                <button
                  key={lvl}
                  type="button"
                  disabled={!canJump}
                  onClick={() => (onOpenList ? onOpenList(lvl) : onOpenMap?.(lvl))}
                  className={`text-left p-3.5 rounded-xl bg-white border border-slate-200 transition-colors ${
                    canJump ? 'hover:border-slate-400 cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <div className={`text-xs font-medium ${CONFIDENCE_TEXT_COLOR[lvl]}`}>
                    {NODE_CONFIDENCE_LABELS[lvl]}
                  </div>
                  <div className="text-2xl font-mono font-semibold text-slate-900 tabular-nums mt-1">
                    {count}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {canJump ? 'Ver filtradas →' : 'etapas'}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Core 3 Executive Blocks */}
        <section className="grid md:grid-cols-2 gap-6">
          {/* Findings */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                01. O que está comprovado
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Principais descobertas e fatos verificados na operação.
              </p>
            </div>
            {activeBrief.findings.length === 0 ? (
              <p className="text-xs text-slate-400 py-2">
                {isEditable
                  ? 'Adicione as descobertas ou use "Gerar rascunho IA".'
                  : 'Nenhum achado registrado ainda.'}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {activeBrief.findings.map((item, idx) => (
                  <li key={`${idx}-${item.slice(0, 12)}`} className="py-2.5 flex items-start justify-between gap-3 text-xs sm:text-sm text-slate-700 leading-relaxed">
                    <span>{item}</span>
                    {isEditable && (
                      <button
                        type="button"
                        onClick={() => removeTextItem('findings', idx)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                        aria-label="Remover descoberta"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {isEditable && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={newFinding}
                  onChange={(e) => setNewFinding(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTextItem('findings', newFinding, () => setNewFinding(''));
                    }
                  }}
                  placeholder="Adicionar descoberta comprovada..."
                  className="flex-1 h-8 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
                <button
                  type="button"
                  onClick={() => addTextItem('findings', newFinding, () => setNewFinding(''))}
                  className="h-8 px-2.5 bg-slate-900 text-white rounded-lg text-xs cursor-pointer"
                  aria-label="Adicionar"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Risks & Bottlenecks */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                02. Maiores gargalos e riscos
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Pontos que travam crescimento, margem ou confiança.
              </p>
            </div>
            {activeBrief.risks.length === 0 ? (
              <p className="text-xs text-slate-400 py-2">
                {isEditable
                  ? 'Liste os riscos ou gargalos prioritários.'
                  : 'Nenhum risco destacado ainda.'}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {activeBrief.risks.map((item, idx) => (
                  <li key={`${idx}-${item.slice(0, 12)}`} className="py-2.5 flex items-start justify-between gap-3 text-xs sm:text-sm text-slate-700 leading-relaxed">
                    <span>{item}</span>
                    {isEditable && (
                      <button
                        type="button"
                        onClick={() => removeTextItem('risks', idx)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                        aria-label="Remover risco"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {isEditable && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={newRisk}
                  onChange={(e) => setNewRisk(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTextItem('risks', newRisk, () => setNewRisk(''));
                    }
                  }}
                  placeholder="Adicionar gargalo ou risco..."
                  className="flex-1 h-8 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
                <button
                  type="button"
                  onClick={() => addTextItem('risks', newRisk, () => setNewRisk(''))}
                  className="h-8 px-2.5 bg-slate-900 text-white rounded-lg text-xs cursor-pointer"
                  aria-label="Adicionar"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Priorities Roadmap */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                03. Próximos passos priorizados
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Plano claro em ordem de impacto, com responsável e prazo.
              </p>
            </div>
            {activeBrief.priorities.length > 0 && (
              <span className="text-xs text-slate-500 tabular-nums">
                {activeBrief.priorities.filter((p) => p.done).length}/{activeBrief.priorities.length} concluídos
              </span>
            )}
          </div>

          {activeBrief.priorities.length === 0 ? (
            <p className="text-xs text-slate-400 py-2">
              {isEditable
                ? 'Adicione as ações prioritárias abaixo.'
                : 'Nenhuma ação priorizada ainda.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {activeBrief.priorities.map((pr, idx) => (
                <div key={pr.id} className="py-3 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    {isEditable ? (
                      <button
                        type="button"
                        onClick={() => togglePriorityDone(pr.id)}
                        className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                          pr.done
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                        aria-label={pr.done ? 'Marcar como pendente' : 'Marcar como concluído'}
                      >
                        {pr.done && <Check className="w-3 h-3" />}
                      </button>
                    ) : (
                      <span className="text-xs font-mono text-slate-400 tabular-nums mt-0.5 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    )}
                    <div className="min-w-0">
                      <div
                        className={`text-sm font-medium ${
                          pr.done ? 'text-slate-400 line-through' : 'text-slate-900'
                        }`}
                      >
                        {pr.title}
                      </div>
                      {(pr.owner || pr.dueDate || pr.impact) && (
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-0.5">
                          {pr.owner && <span>{pr.owner}</span>}
                          {pr.owner && (pr.dueDate || pr.impact) && <span aria-hidden="true">·</span>}
                          {pr.dueDate && <span>{pr.dueDate}</span>}
                          {pr.dueDate && pr.impact && <span aria-hidden="true">·</span>}
                          {pr.impact && <span className="text-emerald-700 font-medium">{pr.impact}</span>}
                        </div>
                      )}
                    </div>
                  </div>
                  {isEditable && (
                    <button
                      type="button"
                      onClick={() => removePriority(pr.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                      aria-label="Remover prioridade"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {isEditable && (
            <div className="grid sm:grid-cols-12 gap-2 pt-2 border-t border-slate-100">
              <input
                type="text"
                value={newPriorityTitle}
                onChange={(e) => setNewPriorityTitle(e.target.value)}
                placeholder="Nova ação prioritária..."
                className="sm:col-span-5 h-8 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
              <input
                type="text"
                value={newPriorityOwner}
                onChange={(e) => setNewPriorityOwner(e.target.value)}
                placeholder="Dono"
                className="sm:col-span-2 h-8 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
              <input
                type="text"
                value={newPriorityDue}
                onChange={(e) => setNewPriorityDue(e.target.value)}
                placeholder="Prazo"
                className="sm:col-span-2 h-8 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
              <input
                type="text"
                value={newPriorityImpact}
                onChange={(e) => setNewPriorityImpact(e.target.value)}
                placeholder="Impacto estimado"
                className="sm:col-span-2 h-8 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
              <button
                type="button"
                onClick={addPriority}
                className="sm:col-span-1 h-8 bg-slate-900 text-white rounded-lg text-xs font-medium flex items-center justify-center cursor-pointer"
                aria-label="Adicionar ação"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </section>

        {/* Bottom Split: Pending Decisions + Missing Evidence/Inputs */}
        <section className="grid md:grid-cols-2 gap-6">
          {/* Needs OK / Approvals */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Precisa do seu OK
              </h2>
              {overview.approvedReviewsCount > 0 && (
                <span className="inline-flex items-center gap-1 text-xs text-emerald-700 font-medium tabular-nums">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {overview.approvedReviewsCount} aprovada(s)
                </span>
              )}
            </div>

            {overview.unresolvedReviews.length === 0 ? (
              <p className="text-xs text-slate-500 py-2 leading-relaxed">
                Nenhuma solicitação ou ajuste aberto no momento.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {overview.unresolvedReviews.slice(0, 6).map((rev) => (
                  <button
                    key={rev.id}
                    type="button"
                    onClick={() => onJumpToNode?.(rev.funnelId, rev.nodeId)}
                    className="w-full text-left py-2.5 flex items-start justify-between gap-3 hover:bg-slate-50 rounded-lg px-1.5 -mx-1.5 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {rev.nodeLabel || 'Etapa do fluxo'}
                      </div>
                      <div className="text-xs text-slate-600 line-clamp-2 mt-0.5">
                        {rev.authorName}: {rev.message || 'Solicitou revisão.'}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Missing Inputs & Evidence */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                O que falta enviar / confirmar
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                {activeBrief.missingInputs.length + overview.pendingEvidence.length} item(ns)
              </span>
            </div>

            {activeBrief.missingInputs.length === 0 && overview.pendingEvidence.length === 0 ? (
              <p className="text-xs text-slate-500 py-2 leading-relaxed">
                Tudo certo por enquanto — sem acessos ou evidências pendentes.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {activeBrief.missingInputs.map((item, idx) => (
                  <li key={`mi-${idx}`} className="py-2 flex items-start justify-between gap-3 text-xs text-slate-700">
                    <span>{item}</span>
                    {isEditable && (
                      <button
                        type="button"
                        onClick={() => removeTextItem('missingInputs', idx)}
                        className="p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                        aria-label="Remover pendência"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </li>
                ))}
                {overview.pendingEvidence.slice(0, 8).map((ev) => (
                  <li key={`ev-${ev.funnelId}-${ev.nodeId}`} className="py-2">
                    <button
                      type="button"
                      onClick={() => onJumpToNode?.(ev.funnelId, ev.nodeId)}
                      className="w-full text-left flex items-center justify-between gap-2 text-xs hover:text-slate-950 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-slate-800">{ev.nodeLabel}</span>
                        <span className="text-slate-400"> · {ev.funnelName}</span>
                        {ev.note && (
                          <div className="text-[11px] text-slate-500 mt-0.5">{ev.note}</div>
                        )}
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {isEditable && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={newMissing}
                  onChange={(e) => setNewMissing(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTextItem('missingInputs', newMissing, () => setNewMissing(''));
                    }
                  }}
                  placeholder="Ex.: Acesso ao GA4, prints dos anúncios ativos..."
                  className="flex-1 h-8 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
                <button
                  type="button"
                  onClick={() => addTextItem('missingInputs', newMissing, () => setNewMissing(''))}
                  className="h-8 px-2.5 bg-slate-900 text-white rounded-lg text-xs cursor-pointer"
                  aria-label="Adicionar"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Visual Proofs Strip (if assets exist) */}
        {overview.visualProofs.length > 0 && shareToken && (
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-slate-500" />
              <h2 className="text-sm font-semibold text-slate-900">Provas visuais anexadas</h2>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {overview.visualProofs.map((proof) => (
                <button
                  key={`${proof.funnelId}-${proof.assetId}`}
                  type="button"
                  onClick={() => onJumpToNode?.(proof.funnelId, proof.nodeId)}
                  className="group text-left bg-white border border-slate-200 hover:border-slate-400 rounded-xl overflow-hidden cursor-pointer transition-colors"
                >
                  <div className="h-28 bg-slate-100 overflow-hidden">
                    {proof.kind === 'image' && proof.inlineSafe ? (
                      <img
                        src={getPublicShareAssetUrl(shareToken, proof.funnelId, proof.assetId, unlockToken)}
                        alt={proof.assetLabel}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-slate-500">
                        {proof.kind === 'video' ? 'Vídeo anexado' : 'Arquivo anexado'}
                      </div>
                    )}
                  </div>
                  <div className="p-2.5">
                    <div className="text-xs font-medium text-slate-900 truncate">{proof.nodeLabel}</div>
                    <div className="text-[11px] text-slate-500 truncate">{proof.assetLabel}</div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Subfunnels Directory */}
        {subfunnels.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-slate-500" />
              <h2 className="text-sm font-semibold text-slate-900">
                Fluxos detalhados deste projeto ({subfunnels.length})
              </h2>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {subfunnels.map((sf) => (
                <button
                  key={sf.id}
                  type="button"
                  onClick={() => onOpenSubfunnel?.(sf.id)}
                  className="text-left p-4 bg-white border border-slate-200 hover:border-slate-400 rounded-xl flex items-center justify-between gap-3 cursor-pointer transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">{sf.name}</div>
                    <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                      {sf.nodes.length} etapas
                      {sf.documents && sf.documents.length > 0
                        ? ` · ${sf.documents.length} doc(s)`
                        : ''}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          </section>
        )}

        {!hasContentBlocks && !isEditable && (
          <p className="text-xs text-slate-400 text-center py-4">
            A equipe ainda não publicou o texto narrativo da capa executiva. Use as abas Mapa ou Lista acima para navegar pelas etapas.
          </p>
        )}
      </div>
    </div>
  );
}
