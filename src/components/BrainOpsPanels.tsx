import { useState, type ChangeEvent } from 'react';
import {
  Bot,
  CheckCircle2,
  Download,
  Play,
  Plus,
  RefreshCw,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  askBusinessBrainApi,
  createBrainItemApi,
  createBrainRuleApi,
  createBrainTaskApi,
  createBrainUserApi,
  exportBrainBundleApi,
  generateExecutiveDigestApi,
  importBrainBundleApi,
  processRetryQueueApi,
  runBrainRuleManuallyApi,
  runRetentionSweepApi,
  toggleBrainRuleApi,
  updateBrainUserApi,
  updateConnectorStatusApi,
  updateRetentionPolicyApi,
} from '../lib/brainApi.ts';
import {
  BRAIN_RULE_ACTION_LABELS,
  BRAIN_RULE_TRIGGER_LABELS,
  BRAIN_USER_ROLE_LABELS,
  type BrainAiAnswer,
  type BrainRuleActionType,
  type BrainRuleTrigger,
  type BrainState,
  type BrainUserRole,
} from '../shared/brainTypes.ts';
import type { BrandRecord } from '../shared/types.ts';

interface BrainOpsPanelProps {
  brain: BrainState;
  brands: BrandRecord[];
  onRefresh: (msg?: string) => Promise<void>;
}

export function BrainAutomationPanel({ brain, onRefresh }: BrainOpsPanelProps) {
  const [name, setName] = useState('');
  const [trigger, setTrigger] = useState<BrainRuleTrigger>('item_created');
  const [actionType, setActionType] = useState<BrainRuleActionType>('create_task');
  const [titleTemplate, setTitleTemplate] = useState('Revisar: {{title}}');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [n8nEditing, setN8nEditing] = useState(false);
  const [n8nUrlDraft, setN8nUrlDraft] = useState('');

  const handleAddRule = async () => {
    if (!name.trim()) return;
    setError(null);
    try {
      await createBrainRuleApi({
        name: name.trim(),
        trigger,
        actionType,
        actionConfig: {
          titleTemplate: titleTemplate.trim() || 'Ação: {{title}}',
          webhookUrl: webhookUrl.trim() || undefined,
          priority: 'media',
        },
        active: true,
      });
      setName('');
      setWebhookUrl('');
      await onRefresh('Regra automática criada.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar regra.');
    }
  };

  return (
    <div className="space-y-6 text-xs">
      {error && (
        <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-700">
          {error}
        </div>
      )}

      {/* Rules Builder */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Motor de Regras & Gatilhos Internos</h3>
            <p className="text-[11px] text-slate-500">Quando acontecer X → executar ação Y automaticamente e gravar prova.</p>
          </div>
        </div>
        <div className="p-4 bg-slate-50/70 border-b border-slate-100 grid grid-cols-1 md:grid-cols-5 gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome da regra" className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white" />
          <select value={trigger} onChange={(e) => setTrigger(e.target.value as BrainRuleTrigger)} className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white">
            {Object.entries(BRAIN_RULE_TRIGGER_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <select value={actionType} onChange={(e) => setActionType(e.target.value as BrainRuleActionType)} className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white">
            {Object.entries(BRAIN_RULE_ACTION_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <input
            value={actionType === 'notify_webhook' ? webhookUrl : titleTemplate}
            onChange={(e) => (actionType === 'notify_webhook' ? setWebhookUrl(e.target.value) : setTitleTemplate(e.target.value))}
            placeholder={actionType === 'notify_webhook' ? 'https://hooks...' : 'Template ({{title}})'}
            className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
          />
          <button type="button" onClick={handleAddRule} className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold flex items-center justify-center gap-1 cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            Adicionar
          </button>
        </div>
        <div className="divide-y divide-slate-100">
          {brain.rules.map((r) => (
            <div key={r.id} className="px-5 py-3 flex items-center justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <div className="font-semibold text-slate-900">{r.name}</div>
                <div className="text-[11px] text-slate-500">
                  {BRAIN_RULE_TRIGGER_LABELS[r.trigger]} → {BRAIN_RULE_ACTION_LABELS[r.actionType]} ·{' '}
                  <span className="font-mono tabular-nums">{r.runCount} execução(ões)</span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    await runBrainRuleManuallyApi(r.id, 'Teste de Regra');
                    await onRefresh(`Regra "${r.name}" executada e registrada nas provas.`);
                  }}
                  className="px-2.5 py-1 border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1 cursor-pointer"
                >
                  <Play className="w-3 h-3" />
                  Executar
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await toggleBrainRuleApi(r.id, !r.active);
                    await onRefresh(r.active ? 'Regra pausada.' : 'Regra ativada.');
                  }}
                  className={`px-2.5 py-1 rounded-lg border font-medium cursor-pointer ${
                    r.active
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-slate-50 border-slate-200 text-slate-500'
                  }`}
                >
                  {r.active ? 'Ativa' : 'Pausada'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Retry Queue */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Fila Automática de Retentativa & Dead-Letter</h3>
            <p className="text-[11px] text-slate-500 font-mono tabular-nums">
              {brain.retryQueue.length} job(s) · {brain.retryQueue.filter((j) => j.status === 'dead_letter').length} em falha definitiva
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const res = await processRetryQueueApi();
                await onRefresh(`Fila processada: ${res.processed} job(s), ${res.succeeded} OK.`);
              } finally {
                setBusy(false);
              }
            }}
            className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            Processar Fila
          </button>
        </div>
        {brain.retryQueue.length === 0 ? (
          <div className="p-6 text-slate-400 text-center">Nenhum job pendente na fila de retentativa.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {brain.retryQueue.slice(0, 15).map((j) => (
              <div key={j.id} className="px-5 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 truncate">{j.label}</div>
                  <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                    {j.status} · tentativa {j.attempts}/{j.maxAttempts}
                    {j.lastError ? ` · ${j.lastError}` : ''}
                  </div>
                </div>
                {j.status !== 'succeeded' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await processRetryQueueApi(j.id);
                      await onRefresh('Tentativa executada.');
                    }}
                    className="px-2.5 py-1 border border-slate-200 hover:bg-slate-50 rounded cursor-pointer shrink-0"
                  >
                    Reenviar
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Modular Connectors */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">Conectores do Ecossistema</h3>
        </div>
        <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
          {brain.connectors.map((c) => {
            const isEnvBacked =
              c.id === 'conn-meta' ||
              c.id === 'conn-google' ||
              c.id === 'conn-hotmart' ||
              c.id === 'conn-whatsapp';
            const isLocalActive = c.id === 'conn-drive' || c.id === 'conn-bi';
            const isWebhookConfig = c.id === 'conn-n8n';
            const statusLabel =
              c.status === 'connected'
                ? 'Conectado'
                : c.status === 'configured'
                  ? 'Configurado'
                  : isEnvBacked || isWebhookConfig
                    ? 'Aguardando API'
                    : 'Disponível';
            const statusColor =
              c.status === 'connected'
                ? 'text-emerald-700'
                : c.status === 'configured'
                  ? 'text-blue-700'
                  : isEnvBacked || isWebhookConfig
                    ? 'text-amber-700'
                    : 'text-slate-400';

            return (
              <div key={c.id} className="border border-slate-200 rounded-lg p-3.5 flex flex-col justify-between gap-2.5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{c.name}</span>
                    <span className={`text-[10px] font-medium shrink-0 ${statusColor}`}>
                      {statusLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">{c.description}</p>
                </div>

                {isEnvBacked ? (
                  <span className="text-[10px] font-medium text-slate-400">
                    {c.status === 'available'
                      ? 'Configurar chave em Settings > Secrets'
                      : 'Chave detectada no servidor'}
                  </span>
                ) : isLocalActive ? (
                  <span className="text-[10px] font-medium text-emerald-700">
                    Ativo localmente no servidor
                  </span>
                ) : isWebhookConfig ? (
                  n8nEditing ? (
                    <div className="space-y-1.5">
                      <input
                        type="url"
                        value={n8nUrlDraft}
                        onChange={(e) => setN8nUrlDraft(e.target.value)}
                        placeholder="https://hooks.exemplo.com/webhook"
                        className="w-full px-2 py-1 border border-slate-200 rounded text-[11px] outline-none focus:border-blue-500"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              setError(null);
                              const trimmed = n8nUrlDraft.trim();
                              await updateConnectorStatusApi(c.id, {
                                status: trimmed ? 'configured' : 'available',
                                configuredEndpoint: trimmed,
                              });
                              setN8nEditing(false);
                              await onRefresh(
                                trimmed
                                  ? `Webhook salvo para "${c.name}".`
                                  : `Webhook removido de "${c.name}".`,
                              );
                            } catch (err) {
                              setError(
                                err instanceof Error
                                  ? err.message
                                  : 'URL de webhook inválida.',
                              );
                            }
                          }}
                          className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded text-[11px] font-medium cursor-pointer"
                        >
                          Salvar
                        </button>
                        <button
                          type="button"
                          onClick={() => setN8nEditing(false)}
                          className="px-2 py-1 border border-slate-200 hover:bg-slate-50 rounded text-[11px] cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setN8nUrlDraft(c.configuredEndpoint ?? '');
                          setN8nEditing(true);
                        }}
                        className="self-start px-2.5 py-1 border border-slate-200 hover:bg-slate-50 rounded text-[11px] font-medium cursor-pointer"
                      >
                        {c.configuredEndpoint?.trim() ? 'Editar URL' : 'Configurar URL'}
                      </button>
                      {c.configuredEndpoint?.trim() && (
                        <button
                          type="button"
                          onClick={async () => {
                            await updateConnectorStatusApi(c.id, {
                              status: 'available',
                              configuredEndpoint: '',
                            });
                            await onRefresh(`Webhook removido de "${c.name}".`);
                          }}
                          className="px-2 py-1 border border-slate-200 hover:bg-slate-50 rounded text-[11px] text-rose-600 cursor-pointer"
                        >
                          Limpar
                        </button>
                      )}
                    </div>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      const next = c.status === 'connected' ? 'available' : 'connected';
                      await updateConnectorStatusApi(c.id, { status: next });
                      await onRefresh(`Conector "${c.name}" atualizado.`);
                    }}
                    className="self-start px-2.5 py-1 border border-slate-200 hover:bg-slate-50 rounded text-[11px] font-medium cursor-pointer"
                  >
                    {c.status === 'connected' ? 'Desconectar' : 'Marcar como pronto'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Execution Proofs */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">Provas Auditáveis de Execução ({brain.proofs.length})</h3>
        </div>
        {brain.proofs.length === 0 ? (
          <div className="p-6 text-slate-400 text-center">As execuções de regras, playbooks, aprovações, retenção e IA ficam gravadas aqui.</div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {brain.proofs.slice(0, 40).map((p) => (
              <div key={p.id} className="px-5 py-2.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-slate-800">{p.summary}</div>
                  <div className="text-[10px] text-slate-400 font-mono tabular-nums mt-0.5">
                    {p.actor} · {p.source} · {p.durationMs}ms · {new Date(p.createdAt).toLocaleString('pt-BR')}
                  </div>
                </div>
                <span className={`text-[10px] font-semibold uppercase shrink-0 ${p.status === 'success' ? 'text-emerald-700' : p.status === 'failed' ? 'text-rose-600' : 'text-amber-700'}`}>
                  {p.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function BrainGovernancePanel({ brain, onRefresh }: BrainOpsPanelProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<BrainUserRole>('operator');
  const [password, setPassword] = useState('');
  const [archDays, setArchDays] = useState(brain.retention.archivedItemsDays);
  const [proofDays, setProofDays] = useState(brain.retention.executionProofsDays);
  const [taskDays, setTaskDays] = useState(brain.retention.resolvedTasksDays);
  const [error, setError] = useState<string | null>(null);

  const handleAddUser = async () => {
    setError(null);
    try {
      await createBrainUserApi({ name, email, role, password: password || undefined });
      setName('');
      setEmail('');
      setPassword('');
      await onRefresh('Usuário adicionado com permissões.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar usuário.');
    }
  };

  const handleExport = async () => {
    const bundle = await exportBrainBundleApi();
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vektor-cerebro-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await importBrainBundleApi(parsed);
      await onRefresh(`Backup importado (${res.itemsCount} itens, ${res.tasksCount} tarefas).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Arquivo JSON inválido.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6 text-xs">
      {error && (
        <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-700">{error}</div>
      )}

      {/* Users & Roles */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center gap-2">
          <Users className="w-4 h-4 text-slate-500" />
          <h3 className="text-sm font-semibold text-slate-900">Equipe, Papéis & Permissões Granulares</h3>
        </div>
        <div className="p-4 bg-slate-50/70 border-b border-slate-100 grid grid-cols-1 md:grid-cols-5 gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome" className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white" />
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@empresa.com" className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white" />
          <select value={role} onChange={(e) => setRole(e.target.value as BrainUserRole)} className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white">
            {Object.entries(BRAIN_USER_ROLE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Senha opcional (6+)" className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white" />
          <button type="button" onClick={handleAddUser} className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold cursor-pointer">
            Adicionar Pessoa
          </button>
        </div>
        <div className="divide-y divide-slate-100">
          {brain.users.map((u) => (
            <div key={u.id} className="px-5 py-3 flex items-center justify-between gap-3 flex-wrap">
              <div>
                <div className="font-semibold text-slate-900">{u.name}</div>
                <div className="text-[11px] text-slate-500">
                  {u.email} · {u.hasPassword ? 'Senha protegida' : 'Sem senha local'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={u.role}
                  onChange={async (e) => {
                    await updateBrainUserApi(u.id, { role: e.target.value });
                    await onRefresh('Papel atualizado.');
                  }}
                  className="px-2 py-1 border border-slate-200 rounded bg-white text-[11px]"
                >
                  {Object.entries(BRAIN_USER_ROLE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
                <button
                  type="button"
                  onClick={async () => {
                    await updateBrainUserApi(u.id, { active: !u.active });
                    await onRefresh(u.active ? 'Usuário desativado.' : 'Usuário reativado.');
                  }}
                  className={`px-2 py-1 border rounded text-[11px] cursor-pointer ${
                    u.active ? 'border-emerald-200 text-emerald-700 bg-emerald-50' : 'border-slate-200 text-slate-500'
                  }`}
                >
                  {u.active ? 'Ativo' : 'Inativo'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Retention Policy */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-slate-600" />
          <h3 className="text-sm font-semibold text-slate-900">Política de Retenção Automática</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="space-y-1">
            <span className="text-[11px] text-slate-500">Itens arquivados (dias)</span>
            <input type="number" min={7} value={archDays} onChange={(e) => setArchDays(Number(e.target.value))} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg font-mono" />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-slate-500">Logs de execução (dias)</span>
            <input type="number" min={7} value={proofDays} onChange={(e) => setProofDays(Number(e.target.value))} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg font-mono" />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-slate-500">Tarefas concluídas (dias)</span>
            <input type="number" min={7} value={taskDays} onChange={(e) => setTaskDays(Number(e.target.value))} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg font-mono" />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              await updateRetentionPolicyApi({
                archivedItemsDays: archDays,
                executionProofsDays: proofDays,
                resolvedTasksDays: taskDays,
              });
              await onRefresh('Política de retenção salva.');
            }}
            className="px-3.5 py-1.5 bg-slate-900 text-white rounded-lg font-medium cursor-pointer"
          >
            Salvar Política
          </button>
          <button
            type="button"
            onClick={async () => {
              const res = await runRetentionSweepApi();
              await onRefresh(`Varredura concluída: ${res.removedItems + res.removedProofs + res.removedTasks} registro(s) expirado(s) limpo(s).`);
            }}
            className="px-3.5 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Executar Varredura Agora
          </button>
          {brain.retention.lastSweepAt && (
            <span className="text-[11px] text-slate-400 font-mono">
              Última varredura: {new Date(brain.retention.lastSweepAt).toLocaleString('pt-BR')}
            </span>
          )}
        </div>
      </section>

      {/* Full Portability */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Portabilidade Total (Backup & Restauração)</h3>
        <p className="text-[11px] text-slate-500">
          Exporte ou importe todo o conhecimento, tarefas, vínculos e configurações em formato JSON aberto.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleExport} className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer">
            <Download className="w-3.5 h-3.5" />
            Exportar Cérebro (JSON)
          </button>
          <label className="px-3.5 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg font-medium flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Importar Backup (JSON)
            <input type="file" accept="application/json" onChange={handleImport} className="hidden" />
          </label>
        </div>
      </section>
    </div>
  );
}

export function BrainAiPanel({ brands, onRefresh }: Omit<BrainOpsPanelProps, 'brain'>) {
  const [question, setQuestion] = useState('');
  const [brandId, setBrandId] = useState('');
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<BrainAiAnswer[]>([]);
  const [error, setError] = useState<string | null>(null);

  const ask = async (customQ?: string) => {
    const q = (customQ ?? question).trim();
    if (!q) return;
    setLoading(true);
    setError(null);
    try {
      const res = await askBusinessBrainApi({ question: q, brandId: brandId || undefined });
      setHistory((prev) => [res, ...prev]);
      if (!customQ) setQuestion('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao consultar IA.');
    } finally {
      setLoading(false);
    }
  };

  const runDigest = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await generateExecutiveDigestApi(brandId || undefined);
      setHistory((prev) => [res, ...prev]);
      await onRefresh('Resumo executivo gerado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar resumo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5 text-xs">
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Bot className="w-4 h-4 text-blue-600" />
              IA Contextual com Memória do Negócio
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Lê estratégia, decisões, aprendizados, metas, tarefas abertas e números reais antes de responder.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select value={brandId} onChange={(e) => setBrandId(e.target.value)} className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white">
              <option value="">Todas as marcas</option>
              {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <button
              type="button"
              onClick={runDigest}
              disabled={loading}
              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Resumo Executivo
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            'Onde perdemos mais dinheiro agora?',
            'O que já decidimos e aprendemos?',
            'Quais tarefas estão travando o maior retorno?',
          ].map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => ask(prompt)}
              className="px-2.5 py-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-[11px] text-slate-700 cursor-pointer"
            >
              {prompt}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && ask()}
            placeholder="Pergunte qualquer coisa sobre estratégia, decisões, tarefas, ativos ou receita..."
            className="flex-1 px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-blue-500"
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => ask()}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg font-semibold cursor-pointer"
          >
            {loading ? 'Analisando...' : 'Perguntar'}
          </button>
        </div>

        {error && <div className="text-rose-600">{error}</div>}
      </section>

      {history.map((res, idx) => (
        <section key={`${res.generatedAt}-${idx}`} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="font-semibold text-slate-900">{res.question}</div>
            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                  res.usedFallback
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                {res.usedFallback ? 'Modo local (sem API)' : 'IA Gemini'}
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                {res.sourcesCount.items} itens · {res.sourcesCount.tasks} tarefas · {res.sourcesCount.funnels} funis
              </span>
            </div>
          </div>

          <div className="text-slate-700 whitespace-pre-wrap leading-relaxed">{res.answer}</div>

          {res.highlights.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              {res.highlights.map((h, i) => (
                <div key={i} className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-[11px] text-slate-700">
                  {h}
                </div>
              ))}
            </div>
          )}

          {res.suggestedActions.length > 0 && (
            <div className="border-t border-slate-100 pt-3 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Ações sugeridas (com sua aprovação)
              </div>
              {res.suggestedActions.map((act, ai) => (
                <div key={ai} className="flex items-center justify-between gap-3 p-2.5 border border-slate-200 rounded-lg">
                  <div>
                    <div className="font-medium text-slate-900">{act.title}</div>
                    <div className="text-[11px] text-slate-500">{act.reason}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      if (act.type === 'create_task') {
                        await createBrainTaskApi({
                          title: act.title,
                          description: act.reason,
                          priority: act.priority ?? 'alta',
                          brandId: brandId || undefined,
                        });
                        await onRefresh(`Tarefa criada: "${act.title}".`);
                      } else {
                        await createBrainItemApi({
                          kind: act.kind ?? 'idea',
                          title: act.title,
                          summary: act.reason,
                          brandId: brandId || undefined,
                        });
                        await onRefresh(`Item criado no Cérebro: "${act.title}".`);
                      }
                    }}
                    className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-medium flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Aprovar & Criar
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
