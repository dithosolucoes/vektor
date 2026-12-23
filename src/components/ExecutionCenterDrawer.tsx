import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  FlaskConical,
  Loader2,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  addAgentMemoryApi,
  applyExecutablePlaybookApi,
  checkFunnelUptimeApi,
  decideExecutionRunApi,
  fetchExecutionStateApi,
  fetchExecutiveReportApi,
  fetchFunnelIntelligenceApi,
  setKillSwitchApi,
} from '../lib/executionApi.ts';
import type {
  AbTestDecision,
  AgentMemoryEntry,
  ExecutionRunLog,
  ExecutionStateResponse,
  NetProfitSummary,
  RevenueLeakAlert,
  UptimeCheckResult,
  WhatIfProjection,
} from '../shared/executionTypes.ts';
import { formatCurrencyBRL } from '../shared/funnelMath.ts';

interface ExecutionCenterDrawerProps {
  open: boolean;
  funnelId: string;
  funnelName: string;
  nodes: Array<{ id: string; label: string }>;
  selectedNodeId?: string | null;
  onClose: () => void;
}

type CenterTab = 'runs' | 'roi' | 'playbooks';

const RUN_STATUS_LABELS: Record<ExecutionRunLog['status'], string> = {
  dry_run: 'Sandbox',
  awaiting_approval: 'Aguardando OK',
  succeeded: 'Executado',
  blocked_guardrail: 'Travado por limite',
  blocked_kill_switch: 'Pausado (Kill Switch)',
  rejected: 'Recusado',
  failed: 'Falhou',
};

const RUN_STATUS_CLASSES: Record<ExecutionRunLog['status'], string> = {
  dry_run: 'text-indigo-700',
  awaiting_approval: 'text-amber-700',
  succeeded: 'text-emerald-700',
  blocked_guardrail: 'text-rose-700',
  blocked_kill_switch: 'text-rose-700',
  rejected: 'text-slate-500',
  failed: 'text-rose-700',
};

export function ExecutionCenterDrawer({
  open,
  funnelId,
  funnelName,
  nodes,
  selectedNodeId,
  onClose,
}: ExecutionCenterDrawerProps) {
  const [tab, setTab] = useState<CenterTab>('runs');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [state, setState] = useState<ExecutionStateResponse | null>(null);
  const [leaks, setLeaks] = useState<RevenueLeakAlert[]>([]);
  const [profit, setProfit] = useState<NetProfitSummary | null>(null);
  const [whatIf7d, setWhatIf7d] = useState<WhatIfProjection | null>(null);
  const [whatIf30d, setWhatIf30d] = useState<WhatIfProjection | null>(null);
  const [abDecisions, setAbDecisions] = useState<AbTestDecision[]>([]);
  const [uptimeChecks, setUptimeChecks] = useState<UptimeCheckResult[]>([]);
  const [uptimeBusy, setUptimeBusy] = useState(false);

  const [spendMult, setSpendMult] = useState(1);
  const [convLiftPct, setConvLiftPct] = useState(0);

  const [targetNodeId, setTargetNodeId] = useState<string>(selectedNodeId || nodes[0]?.id || '');
  const [applyingPlaybookId, setApplyingPlaybookId] = useState<string | null>(null);
  const [reportMarkdown, setReportMarkdown] = useState<string | null>(null);
  const [reportBusy, setReportBusy] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);

  const [memKind, setMemKind] = useState<AgentMemoryEntry['kind']>('win');
  const [memLabel, setMemLabel] = useState('');
  const [memNote, setMemNote] = useState('');
  const [memBusy, setMemBusy] = useState(false);
  const [decidingRunId, setDecidingRunId] = useState<string | null>(null);

  useEffect(() => {
    if (selectedNodeId) setTargetNodeId(selectedNodeId);
    else if (!targetNodeId && nodes[0]?.id) setTargetNodeId(nodes[0].id);
  }, [selectedNodeId, nodes, targetNodeId]);

  const loadAll = useCallback(async () => {
    if (!open) return;
    setLoading(true);
    setError(null);
    try {
      const [execState, intel] = await Promise.all([
        fetchExecutionStateApi(funnelId),
        fetchFunnelIntelligenceApi(funnelId, {
          spendMultiplier: spendMult,
          conversionLiftPct: convLiftPct,
        }),
      ]);
      setState(execState);
      setLeaks(intel.leaks);
      setProfit(intel.profit);
      setWhatIf7d(intel.whatIf7d);
      setWhatIf30d(intel.whatIf30d);
      setAbDecisions(intel.abDecisions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar Sala de Guerra.');
    } finally {
      setLoading(false);
    }
  }, [open, funnelId, spendMult, convLiftPct]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isFunnelPaused = Boolean(state?.pausedFunnelIds.includes(funnelId));

  const handleToggleGlobalKill = async () => {
    if (!state) return;
    setError(null);
    try {
      const res = await setKillSwitchApi({ global: !state.globalKillSwitch });
      setState((prev) =>
        prev
          ? { ...prev, globalKillSwitch: res.globalKillSwitch, pausedFunnelIds: res.pausedFunnelIds }
          : prev,
      );
      setNotice(
        res.globalKillSwitch
          ? 'Pausa de emergência GLOBAL ativada. Nenhuma execução automática rodará.'
          : 'Pausa global desativada.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao alternar pausa global.');
    }
  };

  const handleToggleFunnelPause = async () => {
    if (!state) return;
    setError(null);
    try {
      const res = await setKillSwitchApi({ funnelId, paused: !isFunnelPaused });
      setState((prev) =>
        prev
          ? { ...prev, globalKillSwitch: res.globalKillSwitch, pausedFunnelIds: res.pausedFunnelIds }
          : prev,
      );
      setNotice(
        !isFunnelPaused
          ? `Execuções pausadas para “${funnelName}”.`
          : `Execuções retomadas para “${funnelName}”.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao pausar funil.');
    }
  };

  const handleDecision = async (runId: string, decision: 'approve' | 'reject') => {
    setDecidingRunId(runId);
    setError(null);
    try {
      const updated = await decideExecutionRunApi(runId, decision);
      setState((prev) =>
        prev
          ? { ...prev, runs: prev.runs.map((r) => (r.id === updated.id ? updated : r)) }
          : prev,
      );
      setNotice(decision === 'approve' ? 'Execução aprovada e processada.' : 'Proposta recusada.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao processar decisão.');
    } finally {
      setDecidingRunId(null);
    }
  };

  const handleUptimeCheck = async () => {
    setUptimeBusy(true);
    setError(null);
    try {
      const checks = await checkFunnelUptimeApi(funnelId);
      setUptimeChecks(checks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao verificar páginas ao vivo.');
    } finally {
      setUptimeBusy(false);
    }
  };

  const handleApplyPlaybook = async (playbookId: string) => {
    if (!targetNodeId) {
      setError('Selecione uma etapa do funil para aplicar o playbook.');
      return;
    }
    setApplyingPlaybookId(playbookId);
    setError(null);
    try {
      await applyExecutablePlaybookApi(funnelId, targetNodeId, playbookId);
      setNotice('Playbook aplicado à etapa selecionada em modo seguro. Teste no Sandbox antes de ativar.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao aplicar playbook.');
    } finally {
      setApplyingPlaybookId(null);
    }
  };

  const handleLoadReport = async () => {
    setReportBusy(true);
    setError(null);
    try {
      const res = await fetchExecutiveReportApi(funnelId);
      setReportMarkdown(res.markdown);
      setCopiedReport(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar relatório executivo.');
    } finally {
      setReportBusy(false);
    }
  };

  const handleCopyReport = async () => {
    if (!reportMarkdown) return;
    try {
      await navigator.clipboard.writeText(reportMarkdown);
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2000);
    } catch {
      setCopiedReport(false);
    }
  };

  const handleAddMemory = async () => {
    if (!memLabel.trim()) return;
    setMemBusy(true);
    setError(null);
    try {
      const entry = await addAgentMemoryApi({
        funnelId,
        nodeId: targetNodeId || undefined,
        kind: memKind,
        label: memLabel.trim(),
        note: memNote.trim(),
      });
      setState((prev) => (prev ? { ...prev, memory: [entry, ...prev.memory] } : prev));
      setMemLabel('');
      setMemNote('');
      setNotice('Aprendizado salvo na memória operacional do funil.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar memória.');
    } finally {
      setMemBusy(false);
    }
  };

  const pendingRuns = (state?.runs ?? []).filter((r) => r.status === 'awaiting_approval');

  return (
    <div
      className="fixed inset-0 z-[75] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[88vh] bg-white border border-slate-200 rounded-xl shadow-2xl flex flex-col overflow-hidden text-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
              <FlaskConical className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                Sala de Guerra &amp; Execução — {funnelName}
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Sandbox, aprovações, travas de segurança, detector de sangramento em R$ e ROI líquido.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleToggleFunnelPause()}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                isFunnelPaused
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                  : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
              }`}
            >
              {isFunnelPaused ? <PlayCircle className="w-3.5 h-3.5" /> : <PauseCircle className="w-3.5 h-3.5" />}
              {isFunnelPaused ? 'Retomar funil' : 'Pausar funil'}
            </button>
            <button
              type="button"
              onClick={() => void handleToggleGlobalKill()}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                state?.globalKillSwitch
                  ? 'bg-rose-600 text-white border-rose-700 hover:bg-rose-700'
                  : 'bg-white text-rose-700 border-rose-200 hover:bg-rose-50'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              {state?.globalKillSwitch ? 'Kill Switch ATIVO' : 'Kill Switch global'}
            </button>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              title="Atualizar dados"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Stats strip */}
        {state && (
          <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs shrink-0">
            <div>
              <span className="text-slate-500">Execuções totais</span>
              <div className="font-semibold text-slate-900 tabular-nums">{state.stats.totalRuns}</div>
            </div>
            <div>
              <span className="text-slate-500">Ensaios no Sandbox</span>
              <div className="font-semibold text-indigo-700 tabular-nums">{state.stats.dryRuns}</div>
            </div>
            <div>
              <span className="text-slate-500">Aguardando OK</span>
              <div className="font-semibold text-amber-700 tabular-nums">{state.stats.awaitingApproval}</div>
            </div>
            <div>
              <span className="text-slate-500">Retorno estimado</span>
              <div className="font-semibold text-emerald-700 tabular-nums">
                {formatCurrencyBRL(state.stats.estimatedRecoveredBRL)}
              </div>
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="px-6 border-b border-slate-200 flex items-center gap-5 text-xs shrink-0">
          {(
            [
              { id: 'runs', label: `Aprovações & Logs (${state?.runs.length ?? 0})`, icon: Activity },
              { id: 'roi', label: `Sangramento & Lucro (${leaks.length})`, icon: TrendingUp },
              { id: 'playbooks', label: 'Playbooks, Relatório & Memória', icon: BookOpen },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`py-3 flex items-center gap-1.5 font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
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

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {error}
            </div>
          )}
          {notice && (
            <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              {notice}
            </div>
          )}

          {tab === 'runs' && (
            <div className="space-y-5">
              {pendingRuns.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-amber-800">
                    Propostas aguardando sua aprovação ({pendingRuns.length})
                  </h3>
                  <div className="divide-y divide-amber-200 border border-amber-200 rounded-lg bg-amber-50/40">
                    {pendingRuns.map((run) => (
                      <div key={run.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0 space-y-0.5 text-xs">
                          <div className="font-semibold text-slate-900 truncate">{run.nodeLabel}</div>
                          <div className="text-slate-600">{run.summary}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {run.affectedCount} leads · custo est. {formatCurrencyBRL(run.costBRL)} · retorno est.{' '}
                            {formatCurrencyBRL(run.estimatedReturnBRL)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={decidingRunId === run.id}
                            onClick={() => void handleDecision(run.id, 'reject')}
                            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                          >
                            Recusar
                          </button>
                          <button
                            type="button"
                            disabled={decidingRunId === run.id}
                            onClick={() => void handleDecision(run.id, 'approve')}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer disabled:opacity-50"
                          >
                            Aprovar e rodar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-900">Histórico completo de execuções</h3>
                {(state?.runs ?? []).length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
                    Nenhuma execução registrada ainda. Abra qualquer etapa e clique em “Testar no Sandbox”.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                    {(state?.runs ?? []).map((run) => (
                      <div key={run.id} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-semibold text-slate-900 truncate">{run.nodeLabel}</span>
                            <span aria-hidden="true" className="text-slate-300">·</span>
                            <span className={`font-semibold shrink-0 ${RUN_STATUS_CLASSES[run.status]}`}>
                              {RUN_STATUS_LABELS[run.status]}
                            </span>
                          </div>
                          <div className="text-slate-600">{run.summary}</div>
                          <div className="text-[11px] text-slate-400 tabular-nums">
                            {run.actor} · {new Date(run.createdAt).toLocaleString('pt-BR')} · custo{' '}
                            {formatCurrencyBRL(run.costBRL)} · retorno est.{' '}
                            {formatCurrencyBRL(run.estimatedReturnBRL)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'roi' && (
            <div className="space-y-6">
              {/* Net profit breakdown */}
              {profit && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold text-slate-900">Lucro líquido real estimado do funil</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-lg border border-slate-200 bg-white">
                      <div className="text-slate-500">Receita bruta</div>
                      <div className="text-sm font-semibold tabular-nums mt-0.5">
                        {formatCurrencyBRL(profit.grossRevenueBRL)}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 bg-white">
                      <div className="text-slate-500">Custos totais</div>
                      <div className="text-sm font-semibold text-rose-700 tabular-nums mt-0.5">
                        {formatCurrencyBRL(profit.totalCostsBRL)}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 bg-white">
                      <div className="text-slate-500">Lucro líquido</div>
                      <div
                        className={`text-sm font-semibold tabular-nums mt-0.5 ${
                          profit.netProfitBRL >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {formatCurrencyBRL(profit.netProfitBRL)}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 bg-white">
                      <div className="text-slate-500">ROAS real / Margem</div>
                      <div className="text-sm font-semibold tabular-nums mt-0.5">
                        {profit.realRoas.toFixed(2)}x · {profit.netMarginPct.toFixed(1)}%
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Desconta anúncios ({formatCurrencyBRL(profit.adSpendBRL)}), taxas estimadas (
                    {formatCurrencyBRL(profit.platformFeesBRL)}), reembolsos estimados (
                    {formatCurrencyBRL(profit.refundsBRL)}), disparos (
                    {formatCurrencyBRL(profit.dispatchCostBRL)}) e IA ({formatCurrencyBRL(profit.aiCostBRL)}).
                  </p>
                </div>
              )}

              {/* What-if Simulator */}
              <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/70 space-y-3">
                <h3 className="text-xs font-semibold text-slate-900">Simulador “E se...?” (7 e 30 dias)</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <label className="space-y-1">
                    <span className="flex justify-between text-slate-600">
                      <span>Multiplicador de verba</span>
                      <strong className="tabular-nums text-slate-900">{spendMult.toFixed(2)}x</strong>
                    </span>
                    <input
                      type="range"
                      min={0.5}
                      max={3}
                      step={0.1}
                      value={spendMult}
                      onChange={(e) => setSpendMult(Number(e.target.value))}
                      className="w-full"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="flex justify-between text-slate-600">
                      <span>Ganho de conversão esperado</span>
                      <strong className="tabular-nums text-slate-900">
                        {convLiftPct >= 0 ? `+${convLiftPct}` : convLiftPct}%
                      </strong>
                    </span>
                    <input
                      type="range"
                      min={-20}
                      max={50}
                      step={5}
                      value={convLiftPct}
                      onChange={(e) => setConvLiftPct(Number(e.target.value))}
                      className="w-full"
                    />
                  </label>
                </div>
                {whatIf7d && whatIf30d && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {[whatIf7d, whatIf30d].map((proj) => (
                      <div key={proj.days} className="p-3 bg-white border border-slate-200 rounded-lg space-y-1 tabular-nums">
                        <div className="font-semibold text-slate-800">Projeção {proj.days} dias</div>
                        <div className="text-slate-600">
                          Receita: <strong>{formatCurrencyBRL(proj.projectedRevenueBRL)}</strong> · Gasto:{' '}
                          <strong>{formatCurrencyBRL(proj.projectedSpendBRL)}</strong>
                        </div>
                        <div className={proj.deltaNetBRL >= 0 ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}>
                          Lucro líquido: {formatCurrencyBRL(proj.projectedNetBRL)} (
                          {proj.deltaNetBRL >= 0 ? '+' : ''}
                          {formatCurrencyBRL(proj.deltaNetBRL)})
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Revenue Leaks */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-900">
                  Detector de sangramento em R$ ({leaks.length})
                </h3>
                {leaks.length === 0 ? (
                  <div className="p-4 text-xs text-slate-500 border border-slate-200 rounded-lg flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    Nenhum sangramento relevante detectado com os dados atuais deste funil.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                    {leaks.map((leak) => (
                      <div key={leak.id} className="p-3.5 space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-1.5 font-semibold text-slate-900 min-w-0">
                            <AlertTriangle
                              className={`w-3.5 h-3.5 shrink-0 ${
                                leak.severity === 'critical' ? 'text-rose-600' : 'text-amber-600'
                              }`}
                            />
                            <span className="truncate">{leak.nodeLabel}</span>
                          </div>
                          <span className="font-semibold text-rose-700 tabular-nums shrink-0">
                            -{formatCurrencyBRL(leak.estimatedLostBRL)}
                          </span>
                        </div>
                        <div className="text-slate-600">{leak.reason}</div>
                        <div className="text-[11px] text-indigo-700">
                          Ação sugerida: {leak.recommendedAction}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* A/B Statistical Winner */}
              {abDecisions.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-900">Decisor estatístico de testes A/B</h3>
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg text-xs">
                    {abDecisions.map((ab) => (
                      <div key={ab.variationId} className="p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{ab.name}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            A: {ab.rateControlPct.toFixed(2)}% · B: {ab.rateVariationPct.toFixed(2)}% · confiança{' '}
                            {ab.confidencePct.toFixed(1)}%
                          </div>
                        </div>
                        <span
                          className={`font-semibold shrink-0 ${
                            ab.winner === 'variation'
                              ? 'text-emerald-700'
                              : ab.winner === 'control'
                                ? 'text-slate-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {ab.winner === 'variation'
                            ? `Vencedor: B (${ab.liftPct >= 0 ? '+' : ''}${ab.liftPct.toFixed(1)}%)`
                            : ab.winner === 'control'
                              ? 'Vencedor: A'
                              : 'Inconclusivo'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Live Uptime Check */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-900">Monitoramento ao vivo das páginas</h3>
                  <button
                    type="button"
                    disabled={uptimeBusy}
                    onClick={() => void handleUptimeCheck()}
                    className="px-2.5 py-1.5 text-xs font-medium bg-white hover:bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {uptimeBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Activity className="w-3.5 h-3.5" />}
                    Testar URLs agora
                  </button>
                </div>
                {uptimeChecks.length > 0 && (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg text-xs">
                    {uptimeChecks.map((c) => (
                      <div key={c.nodeId} className="p-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-800 truncate">{c.nodeLabel}</div>
                          <div className="text-[11px] text-slate-400 truncate font-mono">{c.url}</div>
                        </div>
                        <span
                          className={`font-semibold shrink-0 tabular-nums ${
                            c.status === 'online'
                              ? 'text-emerald-700'
                              : c.status === 'degraded'
                                ? 'text-amber-700'
                                : 'text-rose-700'
                          }`}
                        >
                          {c.status === 'online'
                            ? `OK ${c.httpCode} · ${c.latencyMs}ms`
                            : c.status === 'degraded'
                              ? `Lenta ${c.httpCode ?? ''} · ${c.latencyMs ?? 0}ms`
                              : c.status === 'skipped'
                                ? 'Ignorada'
                                : c.error || `Fora (${c.httpCode ?? 'erro'})`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'playbooks' && (
            <div className="space-y-6">
              {/* Executable Playbooks */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-900">Playbooks executáveis prontos</h3>
                  <select
                    value={targetNodeId}
                    onChange={(e) => setTargetNodeId(e.target.value)}
                    aria-label="Etapa de destino"
                    className="h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-lg max-w-xs"
                  >
                    {nodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        Etapa: {n.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(state?.playbooks ?? []).map((pb) => (
                    <div key={pb.id} className="p-4 border border-slate-200 rounded-lg bg-white space-y-2.5 flex flex-col">
                      <div className="space-y-1 flex-1">
                        <div className="text-xs font-semibold text-slate-900">{pb.title}</div>
                        <p className="text-[11px] text-slate-600 leading-relaxed">{pb.subtitle}</p>
                        <div className="text-[11px] font-medium text-emerald-700">{pb.estimatedImpactLabel}</div>
                      </div>
                      <button
                        type="button"
                        disabled={applyingPlaybookId === pb.id || !targetNodeId}
                        onClick={() => void handleApplyPlaybook(pb.id)}
                        className="w-full py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg cursor-pointer disabled:opacity-50"
                      >
                        {applyingPlaybookId === pb.id ? 'Aplicando...' : 'Aplicar nesta etapa'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Weekly Executive Report */}
              <div className="space-y-2.5 pt-4 border-t border-slate-200">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-900">Relatório executivo semanal</h3>
                  <div className="flex items-center gap-2">
                    {reportMarkdown && (
                      <button
                        type="button"
                        onClick={() => void handleCopyReport()}
                        className="px-2.5 py-1.5 text-xs font-medium bg-white hover:bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-1 cursor-pointer"
                      >
                        {copiedReport ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedReport ? 'Copiado' : 'Copiar'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={reportBusy}
                      onClick={() => void handleLoadReport()}
                      className="px-2.5 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      {reportBusy ? 'Gerando...' : 'Gerar resumo'}
                    </button>
                  </div>
                </div>
                {reportMarkdown && (
                  <pre className="p-3.5 bg-slate-900 text-slate-100 rounded-lg text-[11px] font-mono whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto">
                    {reportMarkdown}
                  </pre>
                )}
              </div>

              {/* Agent Operational Memory */}
              <div className="space-y-3 pt-4 border-t border-slate-200">
                <h3 className="text-xs font-semibold text-slate-900">Memória operacional dos agentes</h3>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <select
                    value={memKind}
                    onChange={(e) => setMemKind(e.target.value as AgentMemoryEntry['kind'])}
                    className="sm:col-span-2 h-8 px-2 text-xs bg-white border border-slate-200 rounded-lg"
                  >
                    <option value="win">Funcionou</option>
                    <option value="loss">Falhou</option>
                    <option value="insight">Insight</option>
                  </select>
                  <input
                    type="text"
                    value={memLabel}
                    onChange={(e) => setMemLabel(e.target.value)}
                    placeholder="Ex.: Áudio curto às 19h recuperou Pix"
                    className="sm:col-span-4 h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  <input
                    type="text"
                    value={memNote}
                    onChange={(e) => setMemNote(e.target.value)}
                    placeholder="Observação curta (opcional)"
                    className="sm:col-span-4 h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  <button
                    type="button"
                    disabled={memBusy || !memLabel.trim()}
                    onClick={() => void handleAddMemory()}
                    className="sm:col-span-2 h-8 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    Salvar
                  </button>
                </div>

                {(state?.memory ?? []).length > 0 && (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg text-xs">
                    {(state?.memory ?? []).slice(0, 12).map((entry) => (
                      <div key={entry.id} className="p-2.5 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900">{entry.label}</div>
                          {entry.note && <div className="text-[11px] text-slate-500">{entry.note}</div>}
                        </div>
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            entry.kind === 'win'
                              ? 'text-emerald-700'
                              : entry.kind === 'loss'
                                ? 'text-rose-700'
                                : 'text-indigo-700'
                          }`}
                        >
                          {entry.kind === 'win' ? 'Win' : entry.kind === 'loss' ? 'Loss' : 'Insight'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
