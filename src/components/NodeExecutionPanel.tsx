import { useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FlaskConical,
  Loader2,
  Play,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import {
  executeNodeActionApi,
  fetchExecutionStateApi,
  fetchNodeExecutionConfigApi,
  runSandboxDryRunApi,
  saveNodeExecutionConfigApi,
} from '../lib/executionApi.ts';
import {
  DEFAULT_NODE_GUARDRAILS,
  type DryRunReport,
  type ExecutionActionKind,
  type ExecutionMode,
  type ExecutionRunLog,
  type NodeExecutionConfig,
} from '../shared/executionTypes.ts';
import { formatCurrencyBRL } from '../shared/funnelMath.ts';

interface NodeExecutionPanelProps {
  funnelId: string;
  nodeId: string;
  nodeLabel: string;
  readOnly?: boolean;
  onOpenCenter?: () => void;
}

const MODE_OPTIONS: Array<{ value: ExecutionMode; label: string; hint: string }> = [
  { value: 'simulate', label: 'Simular', hint: 'Só ensaia no Sandbox, sem disparar nada.' },
  { value: 'approve', label: 'Pedir OK', hint: 'Gera proposta e aguarda aprovação humana.' },
  { value: 'auto', label: 'Automático', hint: 'Executa respeitando todas as travas.' },
];

const ACTION_OPTIONS: Array<{ value: ExecutionActionKind; label: string }> = [
  { value: 'send_whatsapp_recovery', label: 'Recuperação WhatsApp' },
  { value: 'sla_escalation', label: 'Cobrança SLA vendedor' },
  { value: 'webhook_call', label: 'Disparar webhook seguro' },
  { value: 'pause_campaign_alert', label: 'Alerta de pausa de verba' },
  { value: 'advance_stage', label: 'Avançar leads de etapa' },
  { value: 'custom_script', label: 'Script no Sandbox isolado' },
];

const STATUS_LABELS: Record<ExecutionRunLog['status'], string> = {
  dry_run: 'Sandbox',
  awaiting_approval: 'Aguardando OK',
  succeeded: 'Executado',
  blocked_guardrail: 'Travado (limite)',
  blocked_kill_switch: 'Pausado (Kill Switch)',
  rejected: 'Recusado',
  failed: 'Falhou',
};

const STATUS_CLASSES: Record<ExecutionRunLog['status'], string> = {
  dry_run: 'text-indigo-700',
  awaiting_approval: 'text-amber-700',
  succeeded: 'text-emerald-700',
  blocked_guardrail: 'text-rose-700',
  blocked_kill_switch: 'text-rose-700',
  rejected: 'text-slate-500',
  failed: 'text-rose-700',
};

export function NodeExecutionPanel({
  funnelId,
  nodeId,
  nodeLabel,
  readOnly = false,
  onOpenCenter,
}: NodeExecutionPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dryRunBusy, setDryRunBusy] = useState(false);
  const [runBusy, setRunBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [config, setConfig] = useState<NodeExecutionConfig>({
    funnelId,
    nodeId,
    mode: 'simulate',
    actionKind: 'send_whatsapp_recovery',
    guardrails: { ...DEFAULT_NODE_GUARDRAILS },
    updatedAt: '',
  });
  const [dryRunReport, setDryRunReport] = useState<DryRunReport | null>(null);
  const [recentRuns, setRecentRuns] = useState<ExecutionRunLog[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cfg, state] = await Promise.all([
        fetchNodeExecutionConfigApi(funnelId, nodeId),
        fetchExecutionStateApi(funnelId),
      ]);
      setConfig(cfg);
      setRecentRuns(state.runs.filter((r) => r.nodeId === nodeId).slice(0, 5));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar execução da etapa.');
    } finally {
      setLoading(false);
    }
  }, [funnelId, nodeId]);

  useEffect(() => {
    setDryRunReport(null);
    setNotice(null);
    setError(null);
    void loadData();
  }, [loadData]);

  const handleSave = async (next: NodeExecutionConfig) => {
    setConfig(next);
    if (readOnly) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await saveNodeExecutionConfigApi(funnelId, nodeId, {
        mode: next.mode,
        actionKind: next.actionKind,
        messageTemplate: next.messageTemplate,
        webhookUrl: next.webhookUrl,
        scriptCode: next.scriptCode,
        estimatedCostPerLeadBRL: next.estimatedCostPerLeadBRL,
        expectedRecoveryRatePct: next.expectedRecoveryRatePct,
        guardrails: next.guardrails,
      });
      setConfig(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar configuração.');
    } finally {
      setSaving(false);
    }
  };

  const handleDryRun = async () => {
    setDryRunBusy(true);
    setError(null);
    setNotice(null);
    try {
      const report = await runSandboxDryRunApi(funnelId, nodeId, {
        mode: config.mode,
        actionKind: config.actionKind,
        messageTemplate: config.messageTemplate,
        webhookUrl: config.webhookUrl,
        scriptCode: config.scriptCode,
        estimatedCostPerLeadBRL: config.estimatedCostPerLeadBRL,
        expectedRecoveryRatePct: config.expectedRecoveryRatePct,
        guardrails: config.guardrails,
      });
      setDryRunReport(report);
      setNotice('Ensaio concluído sem disparar nenhuma ação real.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao simular no Sandbox.');
    } finally {
      setDryRunBusy(false);
    }
  };

  const handleExecuteNow = async () => {
    setRunBusy(true);
    setError(null);
    setNotice(null);
    try {
      const idempotencyKey = `${funnelId}:${nodeId}:${config.actionKind}:${Math.floor(Date.now() / 60000)}`;
      const result = await executeNodeActionApi(
        funnelId,
        nodeId,
        {
          mode: config.mode,
          actionKind: config.actionKind,
          messageTemplate: config.messageTemplate,
          webhookUrl: config.webhookUrl,
          scriptCode: config.scriptCode,
          estimatedCostPerLeadBRL: config.estimatedCostPerLeadBRL,
          expectedRecoveryRatePct: config.expectedRecoveryRatePct,
          guardrails: config.guardrails,
        },
        idempotencyKey,
      );
      if (result.dryRun) setDryRunReport(result.dryRun);
      setRecentRuns((prev) => [result.run, ...prev.filter((r) => r.id !== result.run.id)].slice(0, 5));
      setNotice(
        result.deduplicated
          ? 'Ação já registrada no último minuto (proteção contra duplicidade).'
          : result.run.summary,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao executar etapa.');
    } finally {
      setRunBusy(false);
    }
  };

  const modeLabel = MODE_OPTIONS.find((m) => m.value === config.mode)?.label ?? 'Simular';
  const modeClass =
    config.mode === 'auto'
      ? 'text-emerald-700'
      : config.mode === 'approve'
        ? 'text-amber-700'
        : 'text-indigo-700';

  return (
    <div className="p-3 rounded-lg bg-slate-50/90 border border-slate-200/90 space-y-2.5">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between text-left cursor-pointer"
      >
        <div className="text-[11px] font-semibold text-slate-800 flex items-center gap-1.5 min-w-0">
          {expanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          )}
          <FlaskConical className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
          <span className="truncate">Sandbox &amp; Execução</span>
        </div>
        <span className={`text-[10px] font-semibold shrink-0 ${modeClass}`}>{modeLabel}</span>
      </button>

      {expanded && (
        <div className="space-y-2.5 pt-1">
          {loading && (
            <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <Loader2 className="w-3 h-3 animate-spin" />
              Carregando configuração...
            </div>
          )}

          {/* 3-mode selector */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-medium text-slate-600">Modo da etapa</span>
              {saving && <span className="text-[10px] text-slate-400">Salvando...</span>}
            </div>
            <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-200/70 rounded-lg">
              {MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={readOnly}
                  title={opt.hint}
                  onClick={() => void handleSave({ ...config, mode: opt.value })}
                  className={`py-1 text-[10.5px] font-medium rounded-md cursor-pointer transition-colors disabled:opacity-50 ${
                    config.mode === opt.value
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-[10px] text-slate-500">
              {MODE_OPTIONS.find((m) => m.value === config.mode)?.hint}
            </p>
          </div>

          {/* Action kind */}
          <div>
            <label className="block text-[10.5px] text-slate-600 mb-0.5" htmlFor={`exec-act-${nodeId}`}>
              Ação executável
            </label>
            <select
              id={`exec-act-${nodeId}`}
              disabled={readOnly}
              value={config.actionKind}
              onChange={(e) =>
                void handleSave({ ...config, actionKind: e.target.value as ExecutionActionKind })
              }
              className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
            >
              {ACTION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {config.actionKind === 'send_whatsapp_recovery' && (
            <div>
              <label className="block text-[10.5px] text-slate-600 mb-0.5">Mensagem / Script</label>
              <textarea
                rows={2}
                disabled={readOnly}
                value={config.messageTemplate ?? ''}
                onChange={(e) => setConfig((prev) => ({ ...prev, messageTemplate: e.target.value }))}
                onBlur={() => void handleSave(config)}
                placeholder="Oi {{nome}}, seu pedido ainda está separado..."
                className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
              />
            </div>
          )}

          {config.actionKind === 'webhook_call' && (
            <div>
              <label className="block text-[10.5px] text-slate-600 mb-0.5">URL HTTPS segura</label>
              <input
                type="url"
                disabled={readOnly}
                value={config.webhookUrl ?? ''}
                onChange={(e) => setConfig((prev) => ({ ...prev, webhookUrl: e.target.value }))}
                onBlur={() => void handleSave(config)}
                placeholder="https://hooks.exemplo.com/acao"
                className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
              />
            </div>
          )}

          {config.actionKind === 'custom_script' && (
            <div>
              <label className="flex items-center gap-1 text-[10.5px] text-slate-600 mb-0.5">
                <Terminal className="w-3 h-3" />
                Script restrito (150ms, sem rede/chaves)
              </label>
              <textarea
                rows={4}
                disabled={readOnly}
                value={
                  config.scriptCode ??
                  "const quentes = leads.filter(l => l.value >= 200);\nconsole.log('Quentes:', quentes.length);\nreturn { quentes: quentes.length };"
                }
                onChange={(e) => setConfig((prev) => ({ ...prev, scriptCode: e.target.value }))}
                onBlur={() => void handleSave(config)}
                className="w-full px-2 py-1.5 bg-slate-900 text-slate-100 border border-slate-700 rounded text-[10.5px] font-mono leading-relaxed"
              />
            </div>
          )}

          {/* Guardrails */}
          <div className="grid grid-cols-3 gap-1.5">
            <div>
              <label className="block text-[10px] text-slate-500 mb-0.5">Máx/dia</label>
              <input
                type="number"
                min={1}
                disabled={readOnly}
                value={config.guardrails.maxPerDay}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    guardrails: { ...prev.guardrails, maxPerDay: Math.max(1, Number(e.target.value) || 1) },
                  }))
                }
                onBlur={() => void handleSave(config)}
                className="w-full px-1.5 py-1 bg-white border border-slate-200 rounded text-[11px] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] text-slate-500 mb-0.5">Início (h)</label>
              <input
                type="number"
                min={0}
                max={23}
                disabled={readOnly}
                value={config.guardrails.allowedStartHour}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    guardrails: {
                      ...prev.guardrails,
                      allowedStartHour: Math.min(23, Math.max(0, Number(e.target.value) || 0)),
                    },
                  }))
                }
                onBlur={() => void handleSave(config)}
                className="w-full px-1.5 py-1 bg-white border border-slate-200 rounded text-[11px] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] text-slate-500 mb-0.5">Fim (h)</label>
              <input
                type="number"
                min={0}
                max={23}
                disabled={readOnly}
                value={config.guardrails.allowedEndHour}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    guardrails: {
                      ...prev.guardrails,
                      allowedEndHour: Math.min(23, Math.max(0, Number(e.target.value) || 0)),
                    },
                  }))
                }
                onBlur={() => void handleSave(config)}
                className="w-full px-1.5 py-1 bg-white border border-slate-200 rounded text-[11px] tabular-nums"
              />
            </div>
          </div>

          <label className="flex items-center justify-between gap-2 text-[10.5px] text-slate-600 cursor-pointer">
            <span>Respeitar bloqueio LGPD / opt-out</span>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={config.guardrails.respectLgpdOptOut}
              onChange={(e) =>
                void handleSave({
                  ...config,
                  guardrails: { ...config.guardrails, respectLgpdOptOut: e.target.checked },
                })
              }
            />
          </label>

          {/* Action buttons */}
          <div className="grid grid-cols-2 gap-1.5 pt-0.5">
            <button
              type="button"
              disabled={dryRunBusy}
              onClick={() => void handleDryRun()}
              className="px-2 py-1.5 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
            >
              {dryRunBusy ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <FlaskConical className="w-3 h-3" />
              )}
              Testar no Sandbox
            </button>
            <button
              type="button"
              disabled={runBusy || readOnly}
              onClick={() => void handleExecuteNow()}
              className="px-2 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-md text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
            >
              {runBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
              Executar agora
            </button>
          </div>

          {error && (
            <div className="px-2 py-1.5 rounded bg-rose-50 border border-rose-200 text-[10.5px] text-rose-700">
              {error}
            </div>
          )}
          {notice && (
            <div className="px-2 py-1.5 rounded bg-emerald-50 border border-emerald-200 text-[10.5px] text-emerald-800">
              {notice}
            </div>
          )}

          {/* Dry-Run Preview */}
          {dryRunReport && (
            <div className="p-2.5 rounded-md bg-white border border-indigo-200/80 space-y-1.5 text-[10.5px]">
              <div className="font-semibold text-indigo-900 flex items-center justify-between">
                <span>Resultado do ensaio · {nodeLabel}</span>
                <span className="font-mono text-indigo-700">
                  {dryRunReport.projectedRoiMultiple.toFixed(1)}x ROI
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-1 tabular-nums text-slate-600">
                <div>Elegíveis: <strong className="text-slate-900">{dryRunReport.eligibleCount}</strong></div>
                <div>LGPD blq.: <strong className="text-slate-900">{dryRunReport.blockedLgpdCount}</strong></div>
                <div>Custo est.: <strong className="text-slate-900">{formatCurrencyBRL(dryRunReport.estimatedCostBRL)}</strong></div>
                <div>Retorno est.: <strong className="text-emerald-700">{formatCurrencyBRL(dryRunReport.estimatedRecoveryBRL)}</strong></div>
              </div>
              {dryRunReport.warnings.length > 0 && (
                <div className="space-y-0.5 pt-1 border-t border-slate-100 text-amber-800">
                  {dryRunReport.warnings.map((w, i) => (
                    <div key={i} className="flex items-start gap-1">
                      <ShieldAlert className="w-3 h-3 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}
              {dryRunReport.scriptPreview && (
                <div className="pt-1 border-t border-slate-100 font-mono text-[10px]">
                  {dryRunReport.scriptPreview.ok ? (
                    <div className="text-emerald-700">
                      OK ({dryRunReport.scriptPreview.durationMs}ms):{' '}
                      {dryRunReport.scriptPreview.resultSummary || 'sem retorno'}
                    </div>
                  ) : (
                    <div className="text-rose-700">Erro: {dryRunReport.scriptPreview.error}</div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Recent Logs */}
          {recentRuns.length > 0 && (
            <div className="pt-1 border-t border-slate-200/80 space-y-1">
              <div className="flex items-center justify-between text-[10px] text-slate-500">
                <span className="font-semibold">Execuções recentes</span>
                {onOpenCenter && (
                  <button
                    type="button"
                    onClick={onOpenCenter}
                    className="text-indigo-600 hover:underline cursor-pointer"
                  >
                    Ver tudo
                  </button>
                )}
              </div>
              {recentRuns.map((run) => (
                <div key={run.id} className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="truncate text-slate-600">{run.summary}</span>
                  <span className={`font-semibold shrink-0 ${STATUS_CLASSES[run.status]}`}>
                    {STATUS_LABELS[run.status]}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
