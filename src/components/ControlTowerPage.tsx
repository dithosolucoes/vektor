import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bell,
  CheckCircle2,
  Fingerprint,
  History,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  addSuppressionApi,
  createOutboundWebhookRuleApi,
  deleteOutboundWebhookRuleApi,
  evaluateFunnelAlertsApi,
  fetchControlTowerSummaryApi,
  reconcileEventApi,
  removeSuppressionApi,
  retryWebhookLogApi,
  testOutboundWebhookRuleApi,
  updateOutboundWebhookRuleApi,
  type ControlTowerSummaryResponse,
} from '../lib/api.ts';
import {
  ALERT_EVENT_LABELS,
  LEGAL_BASIS_LABELS,
  type AlertEventType,
  type BrandRecord,
  type Funnel,
  type LegalBasisType,
} from '../shared/types.ts';

interface ControlTowerPageProps {
  funnels: Funnel[];
  brands: BrandRecord[];
  onRefreshFunnels: () => Promise<void>;
}

type TowerTab = 'logs' | 'alerts' | 'identity' | 'privacy' | 'audit';

const ALL_ALERT_EVENTS = Object.keys(ALERT_EVENT_LABELS) as AlertEventType[];

const LOG_STATUS_LABELS: Record<string, string> = {
  success: 'Entregue',
  failed: 'Falhou',
  duplicate: 'Duplicado',
  blocked_lgpd: 'Bloqueado LGPD',
};

const LOG_STATUS_TEXT_CLASS: Record<string, string> = {
  success: 'text-emerald-700',
  failed: 'text-rose-700',
  duplicate: 'text-amber-700',
  blocked_lgpd: 'text-indigo-700',
};

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function ControlTowerPage({ funnels, brands, onRefreshFunnels }: ControlTowerPageProps) {
  const [tab, setTab] = useState<TowerTab>('logs');
  const [summary, setSummary] = useState<ControlTowerSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // New outbound webhook rule state
  const [ruleName, setRuleName] = useState('');
  const [ruleUrl, setRuleUrl] = useState('');
  const [ruleBrandId, setRuleBrandId] = useState('');
  const [ruleSecret, setRuleSecret] = useState('');
  const [ruleEvents, setRuleEvents] = useState<AlertEventType[]>([
    'roas_below_breakeven',
    'hot_lead_sla',
    'window_24h_expiring',
  ]);
  const [evalFunnelId, setEvalFunnelId] = useState<string>(funnels[0]?.id ?? '');

  // Log filter
  const [logFilter, setLogFilter] = useState<'all' | 'failed' | 'duplicate' | 'blocked_lgpd'>('all');

  // New suppression entry state
  const [supBrandId, setSupBrandId] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supReason, setSupReason] = useState('Solicitação de descadastro (SAIR)');
  const [supBasis, setSupBasis] = useState<LegalBasisType>('consentimento');

  // Reconciliation inline inputs per event
  const [reconcileDrafts, setReconcileDrafts] = useState<
    Record<string, { utmSource: string; utmCampaign: string }>
  >({});

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchControlTowerSummaryApi();
      setSummary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar a Torre de Controle.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    if (!evalFunnelId && funnels[0]?.id) {
      setEvalFunnelId(funnels[0].id);
    }
  }, [evalFunnelId, funnels]);

  const brandMap = useMemo(() => new Map(brands.map((b) => [b.id, b.name])), [brands]);

  const stitchedLeads = useMemo(() => {
    const list: Array<{
      id: string;
      funnelId: string;
      funnelName: string;
      name: string;
      email: string;
      phone: string;
      aliasesCount: number;
      touchpointsCount: number;
      optedOut: boolean;
      anonymized: boolean;
      legalBasis?: LegalBasisType;
    }> = [];
    for (const f of funnels) {
      for (const l of f.leads ?? []) {
        const aliasesCount = l.identityAliases?.length ?? 0;
        const touchpointsCount = l.touchpoints?.length ?? 0;
        if (aliasesCount > 0 || touchpointsCount > 1 || l.optedOut || l.anonymized) {
          list.push({
            id: l.id,
            funnelId: f.id,
            funnelName: f.name,
            name: l.name,
            email: l.email,
            phone: l.phone,
            aliasesCount,
            touchpointsCount,
            optedOut: Boolean(l.optedOut),
            anonymized: Boolean(l.anonymized),
            legalBasis: l.legalBasis,
          });
        }
      }
    }
    return list;
  }, [funnels]);

  const filteredLogs = useMemo(() => {
    const all = summary?.webhookLogs ?? [];
    if (logFilter === 'all') return all;
    return all.filter((l) => l.status === logFilter);
  }, [summary, logFilter]);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4500);
  };

  const handleToggleRuleEvent = (ev: AlertEventType) => {
    setRuleEvents((prev) =>
      prev.includes(ev) ? prev.filter((item) => item !== ev) : [...prev, ev],
    );
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim() || !ruleUrl.trim() || ruleEvents.length === 0) return;
    setBusyId('create-rule');
    setError(null);
    try {
      await createOutboundWebhookRuleApi({
        name: ruleName.trim(),
        url: ruleUrl.trim(),
        brandId: ruleBrandId || undefined,
        events: ruleEvents,
        active: true,
        secretHeader: ruleSecret.trim() || undefined,
      });
      setRuleName('');
      setRuleUrl('');
      setRuleBrandId('');
      setRuleSecret('');
      await loadSummary();
      flashNotice('Regra de alerta criada com sucesso.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar regra.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleRuleActive = async (id: string, active: boolean) => {
    setBusyId(id);
    setError(null);
    try {
      await updateOutboundWebhookRuleApi(id, { active: !active });
      await loadSummary();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar regra.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteRule = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      await deleteOutboundWebhookRuleApi(id);
      await loadSummary();
      flashNotice('Regra removida.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao remover regra.');
    } finally {
      setBusyId(null);
    }
  };

  const handleTestRule = async (id: string) => {
    setBusyId(`test-${id}`);
    setError(null);
    try {
      const res = await testOutboundWebhookRuleApi(id);
      await loadSummary();
      flashNotice(`Teste disparado (${res.dispatched} envio(s) registrado(s) em Logs).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao disparar teste.');
    } finally {
      setBusyId(null);
    }
  };

  const handleEvaluateAlerts = async () => {
    if (!evalFunnelId) return;
    setBusyId('eval-alerts');
    setError(null);
    try {
      const res = await evaluateFunnelAlertsApi(evalFunnelId);
      await loadSummary();
      flashNotice(
        `${res.triggeredAlerts.length} alerta(s) detectado(s) · ${res.dispatchedCount} webhook(s) disparado(s).`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao avaliar alertas.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRetryLog = async (logId: string) => {
    setBusyId(`retry-${logId}`);
    setError(null);
    try {
      const res = await retryWebhookLogApi(logId);
      await loadSummary();
      flashNotice(
        res.log.status === 'success'
          ? 'Reenvio entregue com sucesso.'
          : `Reenvio falhou novamente: ${res.log.errorMessage || 'erro remoto'}`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao reprocessar log.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddSuppression = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supEmail.trim() && !supPhone.trim()) return;
    setBusyId('add-sup');
    setError(null);
    try {
      await addSuppressionApi({
        brandId: supBrandId || undefined,
        email: supEmail.trim() || undefined,
        phone: supPhone.trim() || undefined,
        reason: supReason.trim() || 'Opt-out manual',
        legalBasis: supBasis,
      });
      setSupEmail('');
      setSupPhone('');
      await loadSummary();
      flashNotice('Contato adicionado à lista de bloqueio LGPD.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao bloquear contato.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveSuppression = async (id: string) => {
    setBusyId(`sup-${id}`);
    setError(null);
    try {
      await removeSuppressionApi(id);
      await loadSummary();
      flashNotice('Bloqueio removido.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao remover bloqueio.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReconcile = async (funnelId: string, eventId: string) => {
    const draft = reconcileDrafts[eventId] ?? { utmSource: 'meta_ads', utmCampaign: '' };
    if (!draft.utmSource.trim()) return;
    setBusyId(`rec-${eventId}`);
    setError(null);
    try {
      await reconcileEventApi(funnelId, eventId, {
        utmSource: draft.utmSource.trim(),
        utmCampaign: draft.utmCampaign.trim() || undefined,
      });
      await Promise.all([loadSummary(), onRefreshFunnels()]);
      flashNotice('Compra conciliada com origem atribuída.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao conciliar evento.');
    } finally {
      setBusyId(null);
    }
  };

  const tabs: Array<{ id: TowerTab; label: string; icon: typeof Activity; count?: number }> = [
    { id: 'logs', label: 'Integrações & Logs', icon: Activity, count: summary?.stats.failedDeliveries },
    { id: 'alerts', label: 'Alertas & Webhooks', icon: Bell, count: summary?.outboundRules.length },
    {
      id: 'identity',
      label: 'Identidade & Conciliação',
      icon: Fingerprint,
      count: summary?.stats.unattributedCount,
    },
    { id: 'privacy', label: 'Privacidade (LGPD)', icon: ShieldCheck, count: summary?.stats.suppressedContacts },
    { id: 'audit', label: 'Auditoria', icon: History, count: summary?.auditLogs.length },
  ];

  return (
    <div className="flex-1 overflow-y-auto bg-[#F8FAFC] p-6 lg:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              Torre de Controle
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Dado confiável, identidade unificada, alertas de saída, logs de entrega e governança LGPD em um só lugar.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              loadSummary();
              onRefreshFunnels();
            }}
            disabled={loading}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar Painel
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-[11px] font-medium text-slate-500">Duplicados Barrados</div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
              {summary?.stats.duplicatesBlocked ?? 0}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Chaves idempotentes</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-[11px] font-medium text-slate-500">Entregas com Falha</div>
            <div
              className={`text-2xl font-semibold font-mono tabular-nums mt-1 ${
                (summary?.stats.failedDeliveries ?? 0) > 0 ? 'text-rose-600' : 'text-slate-900'
              }`}
            >
              {summary?.stats.failedDeliveries ?? 0}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Prontas para reenvio</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-[11px] font-medium text-slate-500">Compras sem Origem</div>
            <div
              className={`text-2xl font-semibold font-mono tabular-nums mt-1 ${
                (summary?.stats.unattributedCount ?? 0) > 0 ? 'text-amber-600' : 'text-slate-900'
              }`}
            >
              {summary?.stats.unattributedCount ?? 0}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Aguardando conciliação</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-[11px] font-medium text-slate-500">Leads Unificados</div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
              {summary?.stats.stitchedLeadsCount ?? 0}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Múltiplos canais/cookies</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-[11px] font-medium text-slate-500">Bloqueio LGPD</div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
              {summary?.stats.suppressedContacts ?? 0}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Contatos suprimidos</div>
          </div>
        </div>

        {/* Feedback Banners */}
        {error && (
          <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}
        {notice && (
          <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {/* Underline Tabs */}
        <div className="border-b border-slate-200 flex items-center gap-1 overflow-x-auto">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span className="font-mono tabular-nums text-[11px] text-slate-400 ml-0.5">
                    ({item.count})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* TAB 1: LOGS */}
        {tab === 'logs' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Logs de Entrada e Saída</h2>
                <p className="text-[11px] text-slate-500">
                  Histórico de webhooks com proteção contra duplicidade, bloqueio LGPD e botão de reenvio.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {(['all', 'failed', 'duplicate', 'blocked_lgpd'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setLogFilter(f)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer whitespace-nowrap shrink-0 ${
                      logFilter === f
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f === 'all'
                      ? 'Todos'
                      : f === 'failed'
                        ? 'Falhas'
                        : f === 'duplicate'
                          ? 'Duplicados'
                          : 'LGPD'}
                  </button>
                ))}
              </div>
            </div>

            {filteredLogs.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-400">
                Nenhum registro de integração encontrado para este filtro.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] text-slate-500 font-medium bg-slate-50/60">
                      <th className="py-2.5 px-4">Data</th>
                      <th className="py-2.5 px-4">Direção</th>
                      <th className="py-2.5 px-4">Evento</th>
                      <th className="py-2.5 px-4">Destino / Origem</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4">Detalhe / Erro</th>
                      <th className="py-2.5 px-4 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                          {formatDateTime(log.createdAt)}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                          {log.direction === 'inbound' ? 'Entrada' : 'Saída'}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-slate-800 whitespace-nowrap">
                          {log.eventKey || log.provider}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 max-w-[200px] truncate">
                          {log.targetUrl || log.provider}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span
                            className={`font-medium ${LOG_STATUS_TEXT_CLASS[log.status] ?? 'text-slate-700'}`}
                          >
                            {LOG_STATUS_LABELS[log.status] ?? log.status}
                          </span>
                          {log.httpStatus ? (
                            <span className="ml-1.5 font-mono text-[11px] text-slate-400">
                              {log.httpStatus}
                            </span>
                          ) : null}
                        </td>
                        <td className="py-2.5 px-4 text-[11px] text-slate-500 max-w-[260px] truncate">
                          {log.errorMessage || log.payloadSummary || '—'}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          {log.direction === 'outbound' && log.status === 'failed' ? (
                            <button
                              type="button"
                              disabled={busyId === `retry-${log.id}`}
                              onClick={() => handleRetryLog(log.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Reenviar ({log.attempts})
                            </button>
                          ) : (
                            <span className="text-[11px] font-mono text-slate-300">
                              {log.attempts}x
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: ALERTS & OUTBOUND WEBHOOKS */}
        {tab === 'alerts' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Evaluate Now */}
            <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Verificação Imediata de Alertas</h2>
                <p className="text-[11px] text-slate-500">
                  Checa ROAS abaixo do break-even, SLA vencido, janelas 24h expirando e falhas de entrega em um funil.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={evalFunnelId}
                  onChange={(e) => setEvalFunnelId(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                >
                  {funnels.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!evalFunnelId || busyId === 'eval-alerts'}
                  onClick={handleEvaluateAlerts}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Bell className="w-3.5 h-3.5" />
                  Avaliar Alertas Agora
                </button>
              </div>
            </div>

            {/* Form */}
            <form
              onSubmit={handleCreateRule}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5 h-fit"
            >
              <h3 className="text-sm font-semibold text-slate-900">Novo Webhook de Saída</h3>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Nome da Regra</label>
                <input
                  type="text"
                  required
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  placeholder="Ex.: Alerta Slack / n8n Comercial"
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">URL HTTPS de Destino</label>
                <input
                  type="url"
                  required
                  value={ruleUrl}
                  onChange={(e) => setRuleUrl(e.target.value)}
                  placeholder="https://hooks.slack.com/..."
                  className="w-full px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Marca (Opcional)</label>
                  <select
                    value={ruleBrandId}
                    onChange={(e) => setRuleBrandId(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  >
                    <option value="">Todas as marcas</option>
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Segredo (Opcional)</label>
                  <input
                    type="text"
                    value={ruleSecret}
                    onChange={(e) => setRuleSecret(e.target.value)}
                    placeholder="Header X-Vektor-Secret"
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1.5">
                  Eventos que Disparam
                </label>
                <div className="space-y-1.5">
                  {ALL_ALERT_EVENTS.map((ev) => (
                    <label
                      key={ev}
                      className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={ruleEvents.includes(ev)}
                        onChange={() => handleToggleRuleEvent(ev)}
                        className="rounded border-slate-300 text-blue-600"
                      />
                      <span>{ALERT_EVENT_LABELS[ev]}</span>
                    </label>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={busyId === 'create-rule' || ruleEvents.length === 0}
                className="w-full py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Salvar Regra de Alerta
              </button>
            </form>

            {/* Rules List */}
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100">
                <h3 className="text-sm font-semibold text-slate-900">
                  Regras Configuradas ({summary?.outboundRules.length ?? 0})
                </h3>
              </div>
              {(!summary?.outboundRules || summary.outboundRules.length === 0) ? (
                <div className="p-10 text-center text-xs text-slate-400">
                  Nenhuma regra de alerta criada. Conecte Slack, WhatsApp, n8n ou Make ao lado.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {summary.outboundRules.map((rule) => (
                    <div key={rule.id} className="p-4 flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 truncate">
                            {rule.name}
                          </span>
                          <span
                            className={`text-[11px] font-medium ${
                              rule.active ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          >
                            {rule.active ? 'Ativa' : 'Pausada'}
                          </span>
                          {rule.brandId && (
                            <span className="text-[11px] text-slate-500">
                              · {brandMap.get(rule.brandId) ?? 'Marca'}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 truncate">{rule.url}</div>
                        <div className="text-[11px] text-slate-500">
                          {rule.events.map((ev) => ALERT_EVENT_LABELS[ev] ?? ev).join(' · ')}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={busyId === `test-${rule.id}`}
                          onClick={() => handleTestRule(rule.id)}
                          className="px-2.5 py-1 text-[11px] font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md flex items-center gap-1 cursor-pointer"
                        >
                          <Send className="w-3 h-3" />
                          Testar
                        </button>
                        <button
                          type="button"
                          disabled={busyId === rule.id}
                          onClick={() => handleToggleRuleActive(rule.id, rule.active)}
                          className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                        >
                          {rule.active ? 'Pausar' : 'Ativar'}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === rule.id}
                          onClick={() => handleDeleteRule(rule.id)}
                          title="Excluir regra"
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: IDENTITY & RECONCILIATION */}
        {tab === 'identity' && (
          <div className="space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100">
                <h2 className="text-sm font-semibold text-slate-900">
                  Fila de Conciliação (Compras sem Origem Atribuída)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Eventos de venda que chegaram sem UTM ou origem definida. Atribua a origem correta para manter o ROAS fiel.
                </p>
              </div>
              {(!summary?.unattributedEvents || summary.unattributedEvents.length === 0) ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  Todas as compras estão conciliadas com origem identificada.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {summary.unattributedEvents.map((ev) => {
                    const draft = reconcileDrafts[ev.id] ?? { utmSource: 'meta_ads', utmCampaign: '' };
                    return (
                      <div key={ev.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900">
                            {ev.funnelName} · <span className="font-mono">{ev.eventType}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                            R$ {Number(ev.value ?? 0).toLocaleString('pt-BR')} ·{' '}
                            {formatDateTime(ev.createdAt)} · fonte: {ev.source}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={draft.utmSource}
                            onChange={(e) =>
                              setReconcileDrafts((prev) => ({
                                ...prev,
                                [ev.id]: { ...draft, utmSource: e.target.value },
                              }))
                            }
                            placeholder="Origem (ex: meta_ads)"
                            className="px-2.5 py-1 text-xs border border-slate-200 rounded-md w-36"
                          />
                          <input
                            type="text"
                            value={draft.utmCampaign}
                            onChange={(e) =>
                              setReconcileDrafts((prev) => ({
                                ...prev,
                                [ev.id]: { ...draft, utmCampaign: e.target.value },
                              }))
                            }
                            placeholder="Campanha (opcional)"
                            className="px-2.5 py-1 text-xs border border-slate-200 rounded-md w-40"
                          />
                          <button
                            type="button"
                            disabled={busyId === `rec-${ev.id}`}
                            onClick={() => handleReconcile(ev.funnelId, ev.id)}
                            className="px-3 py-1 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md cursor-pointer whitespace-nowrap"
                          >
                            Conciliar
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100">
                <h2 className="text-sm font-semibold text-slate-900">
                  Identidades Unificadas & Governança ({stitchedLeads.length})
                </h2>
                <p className="text-[11px] text-slate-500">
                  Leads que tiveram múltiplos pontos de contato, cookies/aliases fundidos ou alteração de status LGPD.
                </p>
              </div>
              {stitchedLeads.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  Ainda não há leads com múltiplos canais mesclados.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] text-slate-500 font-medium bg-slate-50/60">
                        <th className="py-2.5 px-4">Lead</th>
                        <th className="py-2.5 px-4">Funil</th>
                        <th className="py-2.5 px-4">Identificadores</th>
                        <th className="py-2.5 px-4">Touchpoints</th>
                        <th className="py-2.5 px-4">Base Legal / Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {stitchedLeads.map((l) => (
                        <tr key={`${l.funnelId}-${l.id}`}>
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-slate-900">{l.name}</div>
                            <div className="text-[11px] font-mono text-slate-400">
                              {l.email || '—'} · {l.phone || '—'}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-slate-600">{l.funnelName}</td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">
                            {l.aliasesCount} alias(es)
                          </td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">
                            {l.touchpointsCount} contato(s)
                          </td>
                          <td className="py-2.5 px-4 text-[11px]">
                            {l.anonymized ? (
                              <span className="text-slate-500 font-medium">Anonimizado (LGPD)</span>
                            ) : l.optedOut ? (
                              <span className="text-rose-700 font-medium">Opt-out / Bloqueado</span>
                            ) : (
                              <span className="text-slate-600">
                                {l.legalBasis ? LEGAL_BASIS_LABELS[l.legalBasis] : 'Consentimento padrão'}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: PRIVACY (LGPD) */}
        {tab === 'privacy' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <form
              onSubmit={handleAddSuppression}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5 h-fit"
            >
              <h3 className="text-sm font-semibold text-slate-900">Bloquear Contato (Lista SAIR)</h3>
              <p className="text-[11px] text-slate-500">
                Se bloqueado globalmente ou na marca, nenhum funil envia mensagens para este e-mail ou telefone.
              </p>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Escopo</label>
                <select
                  value={supBrandId}
                  onChange={(e) => setSupBrandId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                >
                  <option value="">Global (toda a conta)</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      Marca: {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">E-mail</label>
                <input
                  type="email"
                  value={supEmail}
                  onChange={(e) => setSupEmail(e.target.value)}
                  placeholder="contato@exemplo.com"
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Telefone / WhatsApp</label>
                <input
                  type="text"
                  value={supPhone}
                  onChange={(e) => setSupPhone(e.target.value)}
                  placeholder="5511999998888"
                  className="w-full px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Base Legal</label>
                <select
                  value={supBasis}
                  onChange={(e) => setSupBasis(e.target.value as LegalBasisType)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                >
                  {Object.entries(LEGAL_BASIS_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Motivo</label>
                <input
                  type="text"
                  value={supReason}
                  onChange={(e) => setSupReason(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={busyId === 'add-sup' || (!supEmail.trim() && !supPhone.trim())}
                className="w-full py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                Adicionar à Lista de Bloqueio
              </button>
            </form>

            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100">
                <h3 className="text-sm font-semibold text-slate-900">
                  Lista Global / por Marca de Supressão ({summary?.suppressionList.length ?? 0})
                </h3>
              </div>
              {(!summary?.suppressionList || summary.suppressionList.length === 0) ? (
                <div className="p-10 text-center text-xs text-slate-400">
                  Nenhum contato bloqueado até o momento.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {summary.suppressionList.map((entry) => (
                    <div key={entry.id} className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-mono text-slate-900">
                          {entry.email || entry.phone}
                          {entry.email && entry.phone ? ` · ${entry.phone}` : ''}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {entry.brandId ? `Marca: ${brandMap.get(entry.brandId) ?? entry.brandId}` : 'Escopo Global'}
                          {' · '}
                          {entry.reason}
                          {' · '}
                          {LEGAL_BASIS_LABELS[entry.legalBasis] ?? entry.legalBasis}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busyId === `sup-${entry.id}`}
                        onClick={() => handleRemoveSuppression(entry.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer shrink-0"
                        title="Remover bloqueio"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 5: AUDIT LOG */}
        {tab === 'audit' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100">
              <h2 className="text-sm font-semibold text-slate-900">Trilha de Auditoria Unificada</h2>
              <p className="text-[11px] text-slate-500">
                Histórico único de funis, publicações, LGPD, webhooks, logins, alterações de equipe, pedidos e custos.
              </p>
            </div>
            {(!summary?.auditLogs || summary.auditLogs.length === 0) ? (
              <div className="p-10 text-center text-xs text-slate-400">
                Nenhuma ação auditável registrada ainda.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {summary.auditLogs.map((a) => (
                  <div key={a.id} className="px-5 py-3 flex items-center justify-between gap-4 text-xs">
                    <div className="min-w-0">
                      <span className="font-mono text-slate-800">{a.action}</span>
                      <span className="text-slate-500 ml-2">{a.summary}</span>
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-400 whitespace-nowrap shrink-0">
                      {a.actor} · {formatDateTime(a.createdAt)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
