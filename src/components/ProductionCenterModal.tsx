import { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Database,
  Globe,
  HardDrive,
  Loader2,
  Lock,
  LogOut,
  Pencil,
  Play,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type { BrandRecord, CompanyRecord, Funnel } from '../shared/types.ts';
import { EnterpriseDataTab } from './EnterpriseDataTab.tsx';
import {
  approveMaestroJobApi,
  cancelMaestroJobApi,
  claimOwnerApi,
  createBackupNowApi,
  createTeamAccountApi,
  deleteTeamAccountApi,
  enqueuePixRecoveryApi,
  fetchAuthStatusApi,
  fetchBackupsApi,
  fetchDeploysApi,
  fetchMaestroStateApi,
  fetchProductionHealthApi,
  loginApi,
  logoutSession,
  rejectMaestroJobApi,
  restoreBackupApi,
  runMaestroNowApi,
  runPageQaCheckApi,
  saveDeployBindingApi,
  syncDeployStatusApi,
  toggleMaestroApi,
  toggleRequireLoginApi,
  updateTeamAccountApi,
  type AuthAccount,
  type AuthStatusResponse,
  type AutoBackupItemClient,
  type MaestroStateClient,
  type NodeDeployBindingClient,
  type PageQaReportClient,
  type ProductionHealthResponse,
  type UserAccessMode,
} from '../lib/productionApi.ts';

interface ProductionCenterModalProps {
  activeFunnel?: Funnel | null;
  companies?: CompanyRecord[];
  brands?: BrandRecord[];
  funnels?: Funnel[];
  initialTab?: TabId;
  onPendingApprovalsChange?: (count: number) => void;
  onAuthChanged?: () => Promise<void> | void;
  onRestored: () => Promise<void>;
  onClose: () => void;
}

type TabId = 'health' | 'data' | 'auth' | 'maestro' | 'deploys' | 'backups';

const ROLE_LABELS: Record<AuthAccount['role'], string> = {
  owner: 'Dono (Admin)',
  manager: 'Gestor',
  sales: 'Comercial',
  viewer: 'Leitura',
};

function toggleIdInList(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

function summarizeAccountAccess(acc: AuthAccount): string {
  if (acc.role === 'owner') return 'Acesso total';
  const empCount = acc.companyIds?.length ?? 0;
  const brandCount = acc.brandIds?.length ?? 0;
  const funnelCount = acc.funnelIds?.length ?? 0;
  if (acc.accessMode !== 'restricted' && empCount === 0 && brandCount === 0 && funnelCount === 0) {
    return 'Acesso total';
  }
  const parts: string[] = [];
  if (empCount > 0) parts.push(`${empCount} emp`);
  if (brandCount > 0) parts.push(`${brandCount} ${brandCount === 1 ? 'marca' : 'marcas'}`);
  if (funnelCount > 0) parts.push(`${funnelCount} ${funnelCount === 1 ? 'funil' : 'funis'}`);
  return parts.length > 0 ? parts.join(' · ') : 'Sem acesso';
}

interface AccessScopeSelectorProps {
  role: AuthAccount['role'];
  accessMode: UserAccessMode;
  onChangeAccessMode: (mode: UserAccessMode) => void;
  companyIds: string[];
  onToggleCompany: (id: string) => void;
  brandIds: string[];
  onToggleBrand: (id: string) => void;
  funnelIds: string[];
  onToggleFunnel: (id: string) => void;
  companies: CompanyRecord[];
  brands: BrandRecord[];
  funnels: Funnel[];
}

function AccessScopeSelector({
  role,
  accessMode,
  onChangeAccessMode,
  companyIds,
  onToggleCompany,
  brandIds,
  onToggleBrand,
  funnelIds,
  onToggleFunnel,
  companies,
  brands,
  funnels,
}: AccessScopeSelectorProps) {
  if (role === 'owner') {
    return (
      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
        Dono (Admin) sempre tem acesso total a todas as empresas, marcas e funis.
      </div>
    );
  }

  const totalSelected = companyIds.length + brandIds.length + funnelIds.length;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onChangeAccessMode('all')}
          className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer ${
            accessMode === 'all'
              ? 'bg-[#000000] text-white border-[#000000]'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          Acesso total
        </button>
        <button
          type="button"
          onClick={() => onChangeAccessMode('restricted')}
          className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer ${
            accessMode === 'restricted'
              ? 'bg-[#000000] text-white border-[#000000]'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          Acesso restrito
        </button>
        {accessMode === 'restricted' && (
          <span className={`text-[11px] ${totalSelected === 0 ? 'text-amber-700 font-medium' : 'text-slate-500'}`}>
            {totalSelected === 0
              ? 'Nenhum item marcado = sem acesso'
              : `${companyIds.length} emp · ${brandIds.length} marca(s) · ${funnelIds.length} funil(is)`}
          </span>
        )}
      </div>

      {accessMode === 'restricted' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {/* Empresas */}
          <div className="border border-slate-200 rounded-lg bg-white p-2.5 space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-800">Empresas ({companyIds.length})</div>
            {companies.length === 0 ? (
              <div className="text-[11px] text-slate-400">Nenhuma empresa cadastrada.</div>
            ) : (
              <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                {companies.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={companyIds.includes(c.id)}
                      onChange={() => onToggleCompany(c.id)}
                      className="rounded border-slate-300"
                    />
                    <span className="truncate">{c.name}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Marcas */}
          <div className="border border-slate-200 rounded-lg bg-white p-2.5 space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-800">Marcas ({brandIds.length})</div>
            {brands.length === 0 ? (
              <div className="text-[11px] text-slate-400">Nenhuma marca cadastrada.</div>
            ) : (
              <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                {brands.map((b) => {
                  const compName = companies.find((c) => c.id === b.companyId)?.name;
                  return (
                    <label key={b.id} className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={brandIds.includes(b.id)}
                        onChange={() => onToggleBrand(b.id)}
                        className="rounded border-slate-300"
                      />
                      <span className="truncate">
                        {b.name}
                        {compName ? <span className="text-slate-400"> · {compName}</span> : null}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Funis */}
          <div className="border border-slate-200 rounded-lg bg-white p-2.5 space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-800">Funis específicos ({funnelIds.length})</div>
            {funnels.length === 0 ? (
              <div className="text-[11px] text-slate-400">Nenhum funil cadastrado.</div>
            ) : (
              <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                {funnels.map((f) => (
                  <label key={f.id} className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={funnelIds.includes(f.id)}
                      onChange={() => onToggleFunnel(f.id)}
                      className="rounded border-slate-300"
                    />
                    <span className="truncate">{f.name}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function ProductionCenterModal({
  activeFunnel,
  companies = [],
  brands = [],
  funnels = [],
  initialTab,
  onPendingApprovalsChange,
  onAuthChanged,
  onRestored,
  onClose,
}: ProductionCenterModalProps) {
  const [tab, setTab] = useState<TabId>(initialTab ?? 'health');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [health, setHealth] = useState<ProductionHealthResponse | null>(null);
  const [auth, setAuth] = useState<AuthStatusResponse | null>(null);
  const [maestro, setMaestro] = useState<MaestroStateClient | null>(null);
  const [deploys, setDeploys] = useState<NodeDeployBindingClient[]>([]);
  const [backups, setBackups] = useState<{
    intervalMinutes: number;
    lastBackupAt?: string;
    backups: AutoBackupItemClient[];
  } | null>(null);

  // Auth form states (create)
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPass, setOwnerPass] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPass, setNewUserPass] = useState('');
  const [newUserRole, setNewUserRole] = useState<AuthAccount['role']>('sales');
  const [newUserAccessMode, setNewUserAccessMode] = useState<UserAccessMode>('restricted');
  const [newUserCompanyIds, setNewUserCompanyIds] = useState<string[]>([]);
  const [newUserBrandIds, setNewUserBrandIds] = useState<string[]>([]);
  const [newUserFunnelIds, setNewUserFunnelIds] = useState<string[]>([]);

  // Auth form states (edit existing user)
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPass, setEditPass] = useState('');
  const [editRole, setEditRole] = useState<AuthAccount['role']>('sales');
  const [editActive, setEditActive] = useState(true);
  const [editAccessMode, setEditAccessMode] = useState<UserAccessMode>('all');
  const [editCompanyIds, setEditCompanyIds] = useState<string[]>([]);
  const [editBrandIds, setEditBrandIds] = useState<string[]>([]);
  const [editFunnelIds, setEditFunnelIds] = useState<string[]>([]);

  const startEditingUser = (acc: AuthAccount) => {
    setEditingUserId(acc.id);
    setEditName(acc.name);
    setEditEmail(acc.email);
    setEditPass('');
    setEditRole(acc.role);
    setEditActive(acc.active);
    const hasLists =
      (acc.companyIds?.length ?? 0) > 0 ||
      (acc.brandIds?.length ?? 0) > 0 ||
      (acc.funnelIds?.length ?? 0) > 0;
    setEditAccessMode(acc.role === 'owner' ? 'all' : acc.accessMode ?? (hasLists ? 'restricted' : 'all'));
    setEditCompanyIds(acc.companyIds ?? []);
    setEditBrandIds(acc.brandIds ?? []);
    setEditFunnelIds(acc.funnelIds ?? []);
    setError(null);
    setNotice(null);
  };

  // Maestro recipe form
  const [pixLeadName, setPixLeadName] = useState('');
  const [pixPhone, setPixPhone] = useState('');
  const [pixWebhook, setPixWebhook] = useState('');

  // Deploy & QA form
  const [qaUrl, setQaUrl] = useState('');
  const [qaNodeId, setQaNodeId] = useState(activeFunnel?.nodes[0]?.id ?? '');
  const [deployRepo, setDeployRepo] = useState('');
  const [deployBranch, setDeployBranch] = useState('main');
  const [vercelProjId, setVercelProjId] = useState('');
  const [qaReport, setQaReport] = useState<PageQaReportClient | null>(null);

  const loadAll = async () => {
    setError(null);
    try {
      const [h, a, m, d, b] = await Promise.all([
        fetchProductionHealthApi().catch(() => null),
        fetchAuthStatusApi().catch(() => null),
        fetchMaestroStateApi().catch(() => null),
        fetchDeploysApi(activeFunnel?.id).catch(() => null),
        fetchBackupsApi().catch(() => null),
      ]);
      if (h) setHealth(h);
      if (a) setAuth(a);
      if (m) {
        setMaestro(m);
        onPendingApprovalsChange?.(m.pendingApprovals?.length ?? 0);
      }
      if (d) setDeploys(d.bindings);
      if (b) setBackups(b);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar status.');
    }
  };

  useEffect(() => {
    void loadAll();
  }, [activeFunnel?.id]);

  const runAction = async (fn: () => Promise<void>, successMsg?: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
      if (successMsg) setNotice(successMsg);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao executar ação.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#09090B] text-[#F1F5F9] border-b border-[#CBD5E1]/20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#18181B] border border-[#CBD5E1]/25 flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4 text-[#CBD5E1]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold truncate">Central de Produção & Maestro</h2>
              <p className="text-[11px] text-[#94A3B8] truncate">
                Acesso, motor de execução, GitHub/Vercel, QA de páginas, backups e logs reais
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#94A3B8] hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-4 pt-2 flex items-center gap-1 border-b border-slate-200 bg-slate-50 overflow-x-auto">
          {[
            { id: 'health' as const, label: 'Saúde & Logs', icon: Activity },
            { id: 'data' as const, label: 'Dados & Financeiro', icon: Database },
            { id: 'auth' as const, label: 'Acesso & Equipe', icon: Users },
            { id: 'maestro' as const, label: 'Maestro Ativo', icon: Zap },
            { id: 'deploys' as const, label: 'GitHub, Vercel & QA', icon: Globe },
            { id: 'backups' as const, label: 'Backups', icon: HardDrive },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setError(null);
                  setNotice(null);
                }}
                className={`px-3 py-2 text-xs font-medium border-b-2 flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  tab === t.id
                    ? 'border-[#09090B] text-[#09090B]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
                {t.id === 'maestro' && (maestro?.pendingApprovals?.length ?? 0) > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-white leading-none">
                    {maestro?.pendingApprovals?.length ?? 0}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {notice && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {notice}
            </div>
          )}
          {error && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700">
              {error}
            </div>
          )}

          {/* TAB: ENTERPRISE DATA & FINANCE */}
          {tab === 'data' && <EnterpriseDataTab />}

          {/* TAB: HEALTH & LOGS */}
          {tab === 'health' && (
            <div className="space-y-4">
              {!health ? (
                <div className="py-10 flex items-center justify-center text-slate-400 gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> Carregando status do servidor...
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <div className="border border-slate-200 rounded-xl p-3.5 space-y-1">
                      <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
                        <Database className="w-3.5 h-3.5" /> Banco de dados
                      </div>
                      <div className="font-semibold text-slate-900">{health.databaseLabel}</div>
                    </div>

                    <div className="border border-slate-200 rounded-xl p-3.5 space-y-1">
                      <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
                        <HardDrive className="w-3.5 h-3.5" /> Storage de arquivos
                      </div>
                      <div className="font-semibold text-slate-900">{health.storage.label}</div>
                    </div>

                    <div className="border border-slate-200 rounded-xl p-3.5 space-y-1">
                      <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
                        <Sparkles className="w-3.5 h-3.5" /> IA Gemini
                      </div>
                      <div className="font-semibold text-slate-900">{health.ai.modeLabel}</div>
                      <div className="text-[10px] text-slate-500">
                        Hoje: {health.ai.callsToday} real · {health.ai.fallbackCallsToday} local
                        {health.ai.dailyLimit > 0 ? ` · limite ${health.ai.dailyLimit}/dia` : ''}
                      </div>
                    </div>

                    <div className="border border-slate-200 rounded-xl p-3.5 space-y-1">
                      <div className="text-slate-500 text-[11px]">Pagamentos & Webhooks</div>
                      <div className="font-semibold text-slate-900">
                        Stripe {health.stripeWebhookConfigured ? 'com assinatura ativa' : 'aguardando chave'}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Hotmart, Kiwify, Stripe, WhatsApp e Meta Leads prontos
                      </div>
                    </div>

                    <div className="border border-slate-200 rounded-xl p-3.5 space-y-1">
                      <div className="text-slate-500 text-[11px]">Maestro Ativo</div>
                      <div className="font-semibold text-slate-900">
                        {health.maestro.scheduled} agendada(s) · {health.maestro.succeeded} executada(s)
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {health.maestro.awaitingApi} aguardando API · {health.maestro.failed} falha(s)
                      </div>
                    </div>

                    <div className="border border-slate-200 rounded-xl p-3.5 space-y-1">
                      <div className="text-slate-500 text-[11px]">Monitoramento</div>
                      <div className="font-semibold text-slate-900">
                        {health.logsStats.errors} erro(s) · {health.logsStats.warnings} alerta(s)
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Backups automáticos: a cada {health.backups.intervalMinutes} min ({health.backups.count} salvo(s))
                      </div>
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <span className="font-semibold text-slate-800">Logs recentes do servidor</span>
                      <button
                        type="button"
                        onClick={() => void loadAll()}
                        className="text-[11px] text-slate-600 hover:text-slate-900 flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" /> Atualizar
                      </button>
                    </div>
                    {health.recentLogs.length === 0 ? (
                      <div className="p-5 text-center text-slate-400">Nenhum erro ou alerta registrado nesta sessão.</div>
                    ) : (
                      <div className="divide-y divide-slate-100 max-h-52 overflow-y-auto font-mono text-[10px]">
                        {health.recentLogs.map((log) => (
                          <div key={log.id} className="px-4 py-2 flex items-start gap-2">
                            <span
                              className={`uppercase font-semibold shrink-0 ${
                                log.level === 'error'
                                  ? 'text-rose-600'
                                  : log.level === 'warn'
                                    ? 'text-amber-600'
                                    : 'text-slate-500'
                              }`}
                            >
                              {log.level}
                            </span>
                            <span className="text-slate-400 shrink-0">[{log.scope}]</span>
                            <span className="text-slate-800 break-all">{log.message}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB: AUTH & RBAC */}
          {tab === 'auth' && auth && (
            <div className="space-y-4">
              {!auth.claimed ? (
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                  <div className="flex items-center gap-2 font-semibold text-slate-900">
                    <Lock className="w-4 h-4" /> Configurar conta principal (Dono)
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Crie sua senha inicial para proteger o workspace e adicionar seu time com papéis diferentes (Gestor, Comercial, Leitura). A senha é protegida no servidor com hash seguro.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="Seu nome"
                      className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    />
                    <input
                      type="email"
                      value={ownerEmail}
                      onChange={(e) => setOwnerEmail(e.target.value)}
                      placeholder="Seu e-mail"
                      className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    />
                    <input
                      type="password"
                      value={ownerPass}
                      onChange={(e) => setOwnerPass(e.target.value)}
                      placeholder="Senha (mín. 6 caracteres)"
                      className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runAction(async () => {
                        await claimOwnerApi({ name: ownerName, email: ownerEmail, password: ownerPass });
                        setOwnerPass('');
                        await onAuthChanged?.();
                      }, 'Conta principal criada e sessão iniciada.')
                    }
                    className="px-4 py-2 bg-[#000000] hover:bg-slate-800 text-white rounded-lg font-semibold cursor-pointer"
                  >
                    Criar conta principal
                  </button>
                </div>
              ) : !auth.currentUser ? (
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                  <div className="font-semibold text-slate-900">Entrar na conta</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="email"
                      value={ownerEmail}
                      onChange={(e) => setOwnerEmail(e.target.value)}
                      placeholder="E-mail"
                      className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    />
                    <input
                      type="password"
                      value={ownerPass}
                      onChange={(e) => setOwnerPass(e.target.value)}
                      placeholder="Senha"
                      className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runAction(async () => {
                        await loginApi({ email: ownerEmail, password: ownerPass });
                        setOwnerPass('');
                        await onAuthChanged?.();
                      }, 'Sessão iniciada com sucesso.')
                    }
                    className="px-4 py-2 bg-[#000000] hover:bg-slate-800 text-white rounded-lg font-semibold cursor-pointer"
                  >
                    Entrar
                  </button>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-emerald-900">
                      Logado como {auth.currentUser.name} ({ROLE_LABELS[auth.currentUser.role]})
                    </div>
                    <div className="text-[11px] text-emerald-700">{auth.currentUser.email}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {auth.currentUser.role === 'owner' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(async () => {
                            await toggleRequireLoginApi(!auth.requireLogin);
                            await onAuthChanged?.();
                          }, !auth.requireLogin ? 'Login obrigatório ativado.' : 'Login obrigatório desativado.')
                        }
                        className="px-3 py-1.5 bg-white border border-emerald-300 rounded-lg text-[11px] font-medium text-emerald-900 cursor-pointer"
                      >
                        {auth.requireLogin ? 'Exigindo login: SIM' : 'Exigir login ao acessar'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runAction(async () => {
                          logoutSession();
                          await onAuthChanged?.();
                        }, 'Sessão encerrada.')
                      }
                      className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg text-[11px] font-medium text-slate-700 flex items-center gap-1 cursor-pointer"
                    >
                      <LogOut className="w-3 h-3" /> Sair
                    </button>
                  </div>
                </div>
              )}

              {auth.accounts.length > 0 && (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 font-semibold text-slate-800">
                    Equipe cadastrada ({auth.accounts.length})
                  </div>
                  <div className="divide-y divide-slate-100">
                    {auth.accounts.map((acc) => {
                      const isEditing = editingUserId === acc.id;
                      const accessSummary = summarizeAccountAccess(acc);
                      const isOwner = auth.currentUser?.role === 'owner';
                      const isSelf = auth.currentUser?.id === acc.id;

                      return (
                        <div key={acc.id} className="px-4 py-3 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900 flex items-center gap-2">
                                <span className="truncate">{acc.name}</span>
                                {!acc.active && (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-[10px] font-medium text-rose-700">
                                    Inativo
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-500 truncate">{acc.email}</div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded border text-[10px] font-medium ${
                                  accessSummary === 'Sem acesso'
                                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                                    : accessSummary === 'Acesso total'
                                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                      : 'bg-blue-50 border-blue-200 text-blue-800'
                                }`}
                              >
                                {accessSummary}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-medium text-slate-700">
                                {ROLE_LABELS[acc.role]}
                              </span>
                              {isOwner && (
                                <button
                                  type="button"
                                  onClick={() => (isEditing ? setEditingUserId(null) : startEditingUser(acc))}
                                  className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-[10px] font-medium text-slate-700 flex items-center gap-1 cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" /> {isEditing ? 'Fechar' : 'Editar'}
                                </button>
                              )}
                            </div>
                          </div>

                          {isOwner && isEditing && (
                            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                                <input
                                  value={editName}
                                  onChange={(e) => setEditName(e.target.value)}
                                  placeholder="Nome"
                                  className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                                />
                                <input
                                  type="email"
                                  value={editEmail}
                                  onChange={(e) => setEditEmail(e.target.value)}
                                  placeholder="E-mail"
                                  className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                                />
                                <input
                                  type="password"
                                  value={editPass}
                                  onChange={(e) => setEditPass(e.target.value)}
                                  placeholder="Nova senha (opcional)"
                                  className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                                />
                                <select
                                  value={editRole}
                                  onChange={(e) => {
                                    const nextRole = e.target.value as AuthAccount['role'];
                                    setEditRole(nextRole);
                                    if (nextRole === 'owner') setEditAccessMode('all');
                                  }}
                                  className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                                >
                                  <option value="manager">Gestor</option>
                                  <option value="sales">Comercial</option>
                                  <option value="viewer">Leitura</option>
                                  <option value="owner">Dono (Admin)</option>
                                </select>
                              </div>

                              <label className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-700 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={editActive}
                                  onChange={(e) => setEditActive(e.target.checked)}
                                  className="rounded border-slate-300"
                                />
                                Conta ativa (permitir login)
                              </label>

                              <div className="space-y-1.5">
                                <div className="text-[11px] font-semibold text-slate-800">
                                  O que este usuário pode ver e acessar
                                </div>
                                <AccessScopeSelector
                                  role={editRole}
                                  accessMode={editAccessMode}
                                  onChangeAccessMode={setEditAccessMode}
                                  companyIds={editCompanyIds}
                                  onToggleCompany={(id) => setEditCompanyIds((prev) => toggleIdInList(prev, id))}
                                  brandIds={editBrandIds}
                                  onToggleBrand={(id) => setEditBrandIds((prev) => toggleIdInList(prev, id))}
                                  funnelIds={editFunnelIds}
                                  onToggleFunnel={(id) => setEditFunnelIds((prev) => toggleIdInList(prev, id))}
                                  companies={companies}
                                  brands={brands}
                                  funnels={funnels}
                                />
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void runAction(async () => {
                                        await updateTeamAccountApi(acc.id, {
                                          name: editName.trim(),
                                          email: editEmail.trim(),
                                          ...(editPass.trim() ? { password: editPass } : {}),
                                          role: editRole,
                                          active: editActive,
                                          accessMode: editRole === 'owner' ? 'all' : editAccessMode,
                                          companyIds: editRole === 'owner' || editAccessMode === 'all' ? [] : editCompanyIds,
                                          brandIds: editRole === 'owner' || editAccessMode === 'all' ? [] : editBrandIds,
                                          funnelIds: editRole === 'owner' || editAccessMode === 'all' ? [] : editFunnelIds,
                                        });
                                        setEditingUserId(null);
                                        setEditPass('');
                                        await onAuthChanged?.();
                                      }, 'Alterações salvas.')
                                    }
                                    className="px-3 py-1.5 bg-[#000000] hover:bg-slate-800 text-white rounded-lg text-[11px] font-semibold cursor-pointer"
                                  >
                                    Salvar alterações
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingUserId(null)}
                                    className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-[11px] font-medium cursor-pointer"
                                  >
                                    Cancelar
                                  </button>
                                </div>

                                {!isSelf && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void runAction(async () => {
                                        await deleteTeamAccountApi(acc.id);
                                        setEditingUserId(null);
                                        await onAuthChanged?.();
                                      }, 'Usuário removido.')
                                    }
                                    className="px-2.5 py-1.5 bg-white border border-rose-200 hover:bg-rose-50 text-rose-700 rounded-lg text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" /> Remover
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {auth.currentUser?.role === 'owner' && (
                <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="font-semibold text-slate-900">Adicionar pessoa ao time</div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      value={newUserName}
                      onChange={(e) => setNewUserName(e.target.value)}
                      placeholder="Nome"
                      className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
                    />
                    <input
                      type="email"
                      value={newUserEmail}
                      onChange={(e) => setNewUserEmail(e.target.value)}
                      placeholder="E-mail"
                      className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
                    />
                    <input
                      type="password"
                      value={newUserPass}
                      onChange={(e) => setNewUserPass(e.target.value)}
                      placeholder="Senha (mín. 6)"
                      className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
                    />
                    <select
                      value={newUserRole}
                      onChange={(e) => {
                        const nextRole = e.target.value as AuthAccount['role'];
                        setNewUserRole(nextRole);
                        if (nextRole === 'owner') setNewUserAccessMode('all');
                      }}
                      className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="manager">Gestor</option>
                      <option value="sales">Comercial</option>
                      <option value="viewer">Leitura</option>
                      <option value="owner">Dono (Admin)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-800">
                      Permissões iniciais (você pode editar depois a qualquer momento)
                    </div>
                    <AccessScopeSelector
                      role={newUserRole}
                      accessMode={newUserAccessMode}
                      onChangeAccessMode={setNewUserAccessMode}
                      companyIds={newUserCompanyIds}
                      onToggleCompany={(id) => setNewUserCompanyIds((prev) => toggleIdInList(prev, id))}
                      brandIds={newUserBrandIds}
                      onToggleBrand={(id) => setNewUserBrandIds((prev) => toggleIdInList(prev, id))}
                      funnelIds={newUserFunnelIds}
                      onToggleFunnel={(id) => setNewUserFunnelIds((prev) => toggleIdInList(prev, id))}
                      companies={companies}
                      brands={brands}
                      funnels={funnels}
                    />
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runAction(async () => {
                        await createTeamAccountApi({
                          name: newUserName,
                          email: newUserEmail,
                          password: newUserPass,
                          role: newUserRole,
                          accessMode: newUserRole === 'owner' ? 'all' : newUserAccessMode,
                          companyIds: newUserRole === 'owner' || newUserAccessMode === 'all' ? [] : newUserCompanyIds,
                          brandIds: newUserRole === 'owner' || newUserAccessMode === 'all' ? [] : newUserBrandIds,
                          funnelIds: newUserRole === 'owner' || newUserAccessMode === 'all' ? [] : newUserFunnelIds,
                        });
                        setNewUserName('');
                        setNewUserEmail('');
                        setNewUserPass('');
                        setNewUserCompanyIds([]);
                        setNewUserBrandIds([]);
                        setNewUserFunnelIds([]);
                        await onAuthChanged?.();
                      }, 'Usuário criado.')
                    }
                    className="px-3.5 py-2 bg-[#000000] hover:bg-slate-800 text-white rounded-lg text-[11px] font-semibold cursor-pointer"
                  >
                    Adicionar usuário
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB: MAESTRO ATIVO */}
          {tab === 'maestro' && maestro && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900">
                    Motor de execução em segundo plano ({maestro.enabled ? 'Ativo' : 'Pausado'})
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Executa etapas com espera real (15m, 2h, 24h), checa condições e dispara WhatsApp/n8n com prova.
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runAction(async () => {
                        await toggleMaestroApi(!maestro.enabled);
                      }, maestro.enabled ? 'Maestro pausado.' : 'Maestro ativado.')
                    }
                    className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-[11px] font-medium cursor-pointer"
                  >
                    {maestro.enabled ? 'Pausar' : 'Ativar'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runAction(async () => {
                        await runMaestroNowApi();
                      }, 'Ciclo executado.')
                    }
                    className="px-3 py-1.5 bg-[#09090B] text-white rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3 h-3" /> Executar pendentes
                  </button>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                <div className="font-semibold text-slate-900">Receita rápida: Recuperação de Pix (15m / 2h / 24h)</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    value={pixLeadName}
                    onChange={(e) => setPixLeadName(e.target.value)}
                    placeholder="Nome do lead (opcional)"
                    className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
                  />
                  <input
                    value={pixPhone}
                    onChange={(e) => setPixPhone(e.target.value)}
                    placeholder="Telefone WhatsApp"
                    className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
                  />
                  <input
                    value={pixWebhook}
                    onChange={(e) => setPixWebhook(e.target.value)}
                    placeholder="Webhook n8n/Make (opcional)"
                    className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy || !activeFunnel}
                  onClick={() =>
                    void runAction(async () => {
                      if (!activeFunnel) return;
                      await enqueuePixRecoveryApi({
                        funnelId: activeFunnel.id,
                        leadName: pixLeadName || undefined,
                        phone: pixPhone || undefined,
                        webhookUrl: pixWebhook || undefined,
                      });
                      setPixLeadName('');
                      setPixPhone('');
                    }, 'Cadência de 3 toques agendada (15m, 2h e 24h).')
                  }
                  className="px-3 py-1.5 bg-slate-900 disabled:opacity-50 text-white rounded-lg text-[11px] font-semibold cursor-pointer"
                >
                  Agendar cadência no funil atual
                </button>
              </div>

              {(maestro.pendingApprovals?.length ?? 0) > 0 && (
                <div className="border border-amber-300 bg-amber-50/50 rounded-xl overflow-hidden">
                  <div className="px-4 py-2.5 bg-amber-100/70 border-b border-amber-200 font-semibold text-amber-950 flex items-center justify-between">
                    <span>Aprovações humanas pendentes ({maestro.pendingApprovals!.length})</span>
                    <span className="text-[10px] font-mono text-amber-800">Human-in-the-Loop</span>
                  </div>
                  <div className="divide-y divide-amber-200/70 max-h-56 overflow-y-auto">
                    {maestro.pendingApprovals!.map((p) => (
                      <div key={p.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-slate-900 truncate">{p.label}</div>
                          <div className="text-[10px] text-amber-900/80">
                            {p.approval?.gateLabel || 'Aprovação Humana'} · Resp.: {p.approval?.owner || 'Aprovador'} ·{' '}
                            {new Date(p.approval?.requestedAt || p.runAt).toLocaleString('pt-BR')}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(async () => {
                                await approveMaestroJobApi(p.id, true);
                              }, 'Aprovado e liberado para execução.')
                            }
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-[10.5px] font-semibold cursor-pointer"
                          >
                            Aprovar e executar
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(async () => {
                                await rejectMaestroJobApi(p.id, 'Recusado na fila do Maestro');
                              }, 'Ação recusada e cancelada.')
                            }
                            className="px-2.5 py-1 bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 rounded-md text-[10.5px] font-medium cursor-pointer"
                          >
                            Recusar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 font-semibold text-slate-800">
                  Fila de ações ({maestro.jobs.length})
                </div>
                {maestro.jobs.length === 0 ? (
                  <div className="p-5 text-center text-slate-400">Nenhuma ação agendada ainda.</div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                    {maestro.jobs.map((j) => (
                      <div key={j.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate">{j.label}</div>
                          <div className="text-[10px] text-slate-500">
                            {j.status} · {new Date(j.runAt).toLocaleString('pt-BR')}
                            {j.resultSummary ? ` · ${j.resultSummary}` : ''}
                          </div>
                        </div>
                        {j.status === 'scheduled' && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(async () => {
                                  await runMaestroNowApi(j.id);
                                }, 'Ação executada agora.')
                              }
                              className="px-2 py-1 border border-slate-200 hover:bg-slate-50 rounded text-[10px] cursor-pointer"
                            >
                              Rodar agora
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(async () => {
                                  await cancelMaestroJobApi(j.id);
                                }, 'Ação cancelada.')
                              }
                              className="px-2 py-1 border border-slate-200 text-rose-600 hover:bg-rose-50 rounded text-[10px] cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: GITHUB, VERCEL & PAGE QA */}
          {tab === 'deploys' && (
            <div className="space-y-4">
              {health && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    { name: 'GitHub', info: health.deploys.github },
                    { name: 'Vercel', info: health.deploys.vercel },
                    { name: 'Screenshot Playwright', info: health.deploys.playwrightScreenshot },
                  ].map((s) => (
                    <div key={s.name} className="border border-slate-200 rounded-xl p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">{s.name}</span>
                        <span
                          className={`text-[10px] font-medium ${
                            s.info.configured ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {s.info.configured ? 'Conectado' : 'Aguardando API'}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-1">{s.info.label}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                <div className="font-semibold text-slate-900">Testar página ao vivo (QA + Pixels + Mobile)</div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={qaUrl}
                    onChange={(e) => setQaUrl(e.target.value)}
                    placeholder="https://suapagina.com.br"
                    className="flex-1 px-3 py-2 border border-slate-200 rounded-lg"
                  />
                  {activeFunnel && (
                    <select
                      value={qaNodeId}
                      onChange={(e) => setQaNodeId(e.target.value)}
                      className="px-2.5 py-2 border border-slate-200 rounded-lg bg-white"
                    >
                      {activeFunnel.nodes.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.label}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    disabled={busy || !qaUrl.trim()}
                    onClick={() =>
                      void runAction(async () => {
                        const { report } = await runPageQaCheckApi({
                          url: qaUrl.trim(),
                          funnelId: activeFunnel?.id,
                          nodeId: qaNodeId || undefined,
                        });
                        setQaReport(report);
                      }, 'Análise de página concluída.')
                    }
                    className="px-4 py-2 bg-[#09090B] text-white rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Rodar QA
                  </button>
                </div>

                {qaReport && (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1 text-[11px]">
                    <div className="font-semibold text-slate-900">
                      Status HTTP {qaReport.httpStatus ?? 'erro'} · {qaReport.latencyMs}ms ·{' '}
                      {qaReport.isHttps ? 'HTTPS OK' : 'Sem HTTPS'} ·{' '}
                      {qaReport.hasMobileViewport ? 'Mobile OK' : 'Sem viewport mobile'}
                    </div>
                    <div className="text-slate-600">
                      Pixels: {qaReport.pixelsDetected.length > 0 ? qaReport.pixelsDetected.join(', ') : 'nenhum'} ·{' '}
                      Formulário: {qaReport.hasForm ? 'sim' : 'não'} · Checkout: {qaReport.hasCheckoutLink ? 'sim' : 'não'}
                    </div>
                    {qaReport.issues.map((iss, i) => (
                      <div key={i} className="text-amber-700">• {iss}</div>
                    ))}
                  </div>
                )}
              </div>

              {activeFunnel && (
                <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                  <div className="font-semibold text-slate-900">Vincular repositório GitHub / projeto Vercel à etapa</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      value={deployRepo}
                      onChange={(e) => setDeployRepo(e.target.value)}
                      placeholder="usuario/repositorio"
                      className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
                    />
                    <input
                      value={deployBranch}
                      onChange={(e) => setDeployBranch(e.target.value)}
                      placeholder="main"
                      className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
                    />
                    <input
                      value={vercelProjId}
                      onChange={(e) => setVercelProjId(e.target.value)}
                      placeholder="ID projeto Vercel (opcional)"
                      className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busy || !qaNodeId}
                    onClick={() =>
                      void runAction(async () => {
                        await saveDeployBindingApi({
                          funnelId: activeFunnel.id,
                          nodeId: qaNodeId,
                          repo: deployRepo || undefined,
                          branch: deployBranch || 'main',
                          liveUrl: qaUrl || undefined,
                          vercelProjectId: vercelProjId || undefined,
                        });
                      }, 'Etapa vinculada ao deploy.')
                    }
                    className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-[11px] font-semibold cursor-pointer"
                  >
                    Salvar vínculo
                  </button>

                  {deploys.length > 0 && (
                    <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
                      {deploys.map((b) => (
                        <div key={`${b.funnelId}-${b.nodeId}`} className="py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-medium text-slate-800 truncate">
                              {activeFunnel.nodes.find((n) => n.id === b.nodeId)?.label ?? b.nodeId}
                              {b.repo ? ` · ${b.repo}` : ''}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {b.lastQaSummary ?? b.liveUrl ?? 'Aguardando verificação'}
                              {b.lastCommitSha ? ` · commit ${b.lastCommitSha}` : ''}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void runAction(async () => {
                                await syncDeployStatusApi(b.funnelId, b.nodeId);
                              }, 'Status de deploy atualizado.')
                            }
                            className="px-2 py-1 border border-slate-200 rounded text-[10px] cursor-pointer shrink-0"
                          >
                            Checar deploy
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB: BACKUPS */}
          {tab === 'backups' && backups && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900">
                    Backups automáticos (a cada {backups.intervalMinutes} min)
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Restaurar preserva leads e eventos ao vivo. Mantém os últimos 14 backups automaticamente.
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAction(async () => {
                      await createBackupNowApi();
                    }, 'Backup manual gerado com segurança.')
                  }
                  className="px-3 py-1.5 bg-[#09090B] text-white rounded-lg text-[11px] font-semibold cursor-pointer shrink-0"
                >
                  Gerar backup agora
                </button>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                {backups.backups.length === 0 ? (
                  <div className="p-6 text-center text-slate-400">Nenhum backup gerado ainda.</div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {backups.backups.map((b) => (
                      <div key={b.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-medium text-slate-900">
                            {new Date(b.createdAt).toLocaleString('pt-BR')} ·{' '}
                            {b.reason === 'scheduled' ? 'Automático' : 'Manual'}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {b.stats.companies} emp. · {b.stats.brands} marcas · {b.stats.products} prod. ·{' '}
                            {b.stats.funnels} funis · {Math.round(b.sizeBytes / 1024)} KB
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runAction(async () => {
                              await restoreBackupApi(b.id);
                              await onRestored();
                            }, 'Backup restaurado com sucesso.')
                          }
                          className="px-2.5 py-1 border border-slate-200 hover:bg-slate-50 rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" /> Restaurar
                        </button>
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
