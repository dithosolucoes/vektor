// Session token held strictly in JS memory (never written to localStorage/sessionStorage)
let inMemorySessionToken: string | null = null;

export function setSessionToken(token: string | null): void {
  inMemorySessionToken = token;
}

export function getSessionToken(): string | null {
  return inMemorySessionToken;
}

function authHeaders(extra?: HeadersInit): HeadersInit {
  return {
    'Content-Type': 'application/json',
    'X-Workspace-Client': 'vektor-ui',
    ...(inMemorySessionToken ? { Authorization: `Bearer ${inMemorySessionToken}` } : {}),
    ...(extra ?? {}),
  };
}

async function handleJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Erro HTTP ${res.status}`);
  return data as T;
}

export type UserAccessMode = 'all' | 'restricted';

export interface AuthAccount {
  id: string;
  name: string;
  email: string;
  role: 'owner' | 'manager' | 'sales' | 'viewer';
  accessMode?: UserAccessMode;
  companyIds?: string[];
  brandIds?: string[];
  funnelIds?: string[];
  active: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

export interface AuthStatusResponse {
  claimed: boolean;
  hasEnvPasscode: boolean;
  requireLogin: boolean;
  enforced: boolean;
  failClosedInProd?: boolean;
  needsClaimInProd?: boolean;
  accountsCount: number;
  currentUser: AuthAccount | null;
  accounts: AuthAccount[];
}

export interface ProductionHealthResponse {
  databaseMode: string;
  databaseLabel: string;
  storage: {
    mode: 's3_compatible' | 'local';
    configured: boolean;
    label: string;
    bucket?: string;
    endpointHost?: string;
    missingEnv: string[];
  };
  ai: {
    dateKey: string;
    callsToday: number;
    fallbackCallsToday: number;
    totalCalls: number;
    totalFallbackCalls: number;
    dailyLimit: number;
    remainingToday: number | null;
    geminiKeyConfigured: boolean;
    modeLabel: string;
    budgetBlocked: boolean;
  };
  deploys: {
    github: { configured: boolean; status: string; label: string };
    vercel: { configured: boolean; status: string; label: string };
    playwrightScreenshot: { configured: boolean; status: string; label: string };
  };
  maestro: {
    scheduled: number;
    awaitingApproval?: number;
    succeeded: number;
    awaitingApi: number;
    failed: number;
  };
  backups: { intervalMinutes: number; count: number; lastBackupAt?: string };
  logsStats: { totalBuffered: number; errors: number; warnings: number; uptimeSec: number };
  recentLogs: Array<{ id: string; ts: string; level: 'info' | 'warn' | 'error'; scope: string; message: string }>;
  stripeWebhookConfigured: boolean;
}

export interface NodeDeployBindingClient {
  funnelId: string;
  nodeId: string;
  repo?: string;
  branch?: string;
  liveUrl?: string;
  previewUrl?: string;
  vercelProjectId?: string;
  lastDeployStatus?: 'ready' | 'building' | 'error' | 'unknown';
  lastDeployAt?: string;
  lastCommitSha?: string;
  lastQaStatus?: 'ok' | 'warning' | 'error';
  lastQaAt?: string;
  lastQaSummary?: string;
  screenshotUrl?: string;
  updatedAt: string;
}

export interface PageQaReportClient {
  url: string;
  checkedAt: string;
  ok: boolean;
  status: 'ok' | 'warning' | 'error';
  httpStatus?: number;
  latencyMs: number;
  isHttps: boolean;
  title?: string;
  hasMobileViewport: boolean;
  hasForm: boolean;
  hasCheckoutLink: boolean;
  pixelsDetected: string[];
  issues: string[];
  screenshotStatus: 'captured' | 'awaiting_service' | 'failed';
  screenshotUrl?: string;
}

export interface MaestroStateClient {
  enabled: boolean;
  lastTickAt?: string;
  stats: {
    scheduled: number;
    awaitingApproval?: number;
    succeeded: number;
    awaitingApi: number;
    failed: number;
  };
  pendingApprovals?: Array<{
    id: string;
    funnelId: string;
    label: string;
    actionType: string;
    runAt: string;
    status: string;
    resultSummary?: string;
    approval?: {
      gateNodeId: string;
      gateLabel: string;
      owner?: string;
      requestedAt: string;
    };
  }>;
  jobs: Array<{
    id: string;
    funnelId: string;
    label: string;
    actionType: string;
    runAt: string;
    status: string;
    attempts: number;
    maxAttempts: number;
    resultSummary?: string;
    lastError?: string;
  }>;
  proofs: Array<{
    id: string;
    jobId: string;
    label: string;
    status: string;
    summary: string;
    createdAt: string;
  }>;
}

export interface AutoBackupItemClient {
  id: string;
  createdAt: string;
  reason: 'scheduled' | 'manual';
  sizeBytes: number;
  stats: {
    companies: number;
    brands: number;
    products: number;
    funnels: number;
    brainItems: number;
    brainTasks: number;
  };
}

export const fetchAuthStatusApi = () =>
  fetch('/api/v1/auth/status', { headers: authHeaders() }).then((r) => handleJson<AuthStatusResponse>(r));

export const claimOwnerApi = async (payload: { name: string; email: string; password: string }) => {
  const res = await fetch('/api/v1/auth/claim-owner', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  }).then((r) => handleJson<{ user: AuthAccount; token: string }>(r));
  setSessionToken(res.token);
  return res;
};

export const loginApi = async (payload: { email: string; password: string }) => {
  const res = await fetch('/api/v1/auth/login', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  }).then((r) => handleJson<{ user: AuthAccount; token: string }>(r));
  setSessionToken(res.token);
  return res;
};

export const toggleRequireLoginApi = (requireLogin: boolean) =>
  fetch('/api/v1/auth/require-login', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ requireLogin }),
  }).then((r) => handleJson<{ requireLogin: boolean }>(r));

export function logoutSession(): void {
  setSessionToken(null);
  void fetch('/api/v1/auth/logout', {
    method: 'POST',
    headers: { 'X-Workspace-Client': 'vektor-ui' },
    credentials: 'same-origin',
  }).catch(() => {
    // non-blocking cleanup
  });
}

export const createTeamAccountApi = (payload: {
  name: string;
  email: string;
  password: string;
  role: AuthAccount['role'];
  accessMode?: UserAccessMode;
  companyIds?: string[];
  brandIds?: string[];
  funnelIds?: string[];
}) =>
  fetch('/api/v1/auth/accounts', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  }).then((r) => handleJson<{ user: AuthAccount }>(r));

export const updateTeamAccountApi = (
  id: string,
  patch: Partial<{
    name: string;
    email: string;
    password: string;
    role: AuthAccount['role'];
    active: boolean;
    accessMode: UserAccessMode;
    companyIds: string[];
    brandIds: string[];
    funnelIds: string[];
  }>,
) =>
  fetch(`/api/v1/auth/accounts/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify(patch),
  }).then((r) => handleJson<{ user: AuthAccount }>(r));

export const deleteTeamAccountApi = (id: string) =>
  fetch(`/api/v1/auth/accounts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  }).then((r) => handleJson<{ deleted: boolean }>(r));

export const fetchProductionHealthApi = () =>
  fetch('/api/v1/production/health', { headers: authHeaders() }).then((r) =>
    handleJson<ProductionHealthResponse>(r),
  );

export const fetchDeploysApi = (funnelId?: string) =>
  fetch(`/api/v1/deploys${funnelId ? `?funnelId=${encodeURIComponent(funnelId)}` : ''}`, {
    headers: authHeaders(),
  }).then((r) =>
    handleJson<{ health: ProductionHealthResponse['deploys']; bindings: NodeDeployBindingClient[] }>(r),
  );

export const saveDeployBindingApi = (payload: {
  funnelId: string;
  nodeId: string;
  repo?: string;
  branch?: string;
  liveUrl?: string;
  vercelProjectId?: string;
}) =>
  fetch('/api/v1/deploys', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  }).then((r) => handleJson<{ binding: NodeDeployBindingClient }>(r));

export const syncDeployStatusApi = (funnelId: string, nodeId: string) =>
  fetch('/api/v1/deploys/sync-status', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ funnelId, nodeId }),
  }).then((r) => handleJson<{ binding: NodeDeployBindingClient }>(r));

export const runPageQaCheckApi = (payload: { url: string; funnelId?: string; nodeId?: string }) =>
  fetch('/api/v1/qa/check-page', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  }).then((r) => handleJson<{ report: PageQaReportClient }>(r));

export const fetchMaestroStateApi = () =>
  fetch('/api/v1/maestro', { headers: authHeaders() }).then((r) => handleJson<MaestroStateClient>(r));

export const toggleMaestroApi = (enabled: boolean) =>
  fetch('/api/v1/maestro/toggle', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ enabled }),
  }).then((r) => handleJson<{ enabled: boolean }>(r));

export const enqueuePixRecoveryApi = (payload: {
  funnelId: string;
  leadName?: string;
  phone?: string;
  webhookUrl?: string;
}) =>
  fetch('/api/v1/maestro/recipes/pix-recovery', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  }).then((r) => handleJson<{ jobs: unknown[] }>(r));

export const runMaestroNowApi = (jobId?: string) =>
  fetch('/api/v1/maestro/run', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(jobId ? { jobId } : {}),
  }).then((r) => handleJson<{ summary: { processed: number; succeeded: number; awaitingApi: number; failed: number }; state: MaestroStateClient }>(r));

export const cancelMaestroJobApi = (jobId: string) =>
  fetch(`/api/v1/maestro/jobs/${encodeURIComponent(jobId)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  }).then((r) => handleJson<{ canceled: boolean }>(r));

export const approveMaestroJobApi = (jobId: string, runNow = true) =>
  fetch(`/api/v1/maestro/approvals/${encodeURIComponent(jobId)}/approve`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ runNow }),
  }).then((r) => handleJson<{ job: unknown; state: MaestroStateClient }>(r));

export const rejectMaestroJobApi = (jobId: string, reason?: string) =>
  fetch(`/api/v1/maestro/approvals/${encodeURIComponent(jobId)}/reject`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ reason }),
  }).then((r) => handleJson<{ job: unknown; state: MaestroStateClient }>(r));

export interface EvaluatedAutomationFlowClient {
  triggerNodeId: string;
  triggerLabel: string;
  enabled: boolean;
  triggerEvent: string;
  reason: string;
  wouldFire: boolean;
  enqueuedJobIds: string[];
  steps: Array<{
    nodeId: string;
    type: string;
    label: string;
    summary: string;
  }>;
}

export const evaluateFunnelAutomationApi = (payload: {
  funnelId: string;
  triggerNodeId?: string;
  dryRun?: boolean;
  leadId?: string;
  leadName?: string;
  phone?: string;
}) =>
  fetch('/api/v1/maestro/evaluate-funnel', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  }).then((r) =>
    handleJson<{
      funnelId: string;
      flowsEvaluated: number;
      jobsScheduled: number;
      flows: EvaluatedAutomationFlowClient[];
    }>(r),
  );

export const fetchBackupsApi = () =>
  fetch('/api/v1/backups', { headers: authHeaders() }).then((r) =>
    handleJson<{ intervalMinutes: number; lastBackupAt?: string; backups: AutoBackupItemClient[] }>(r),
  );

export const createBackupNowApi = () =>
  fetch('/api/v1/backups', {
    method: 'POST',
    headers: authHeaders(),
  }).then((r) =>
    handleJson<{ backup: AutoBackupItemClient; intervalMinutes: number; lastBackupAt?: string; backups: AutoBackupItemClient[] }>(r),
  );

export const restoreBackupApi = (backupId: string) =>
  fetch(`/api/v1/backups/${encodeURIComponent(backupId)}/restore`, {
    method: 'POST',
    headers: authHeaders(),
  }).then((r) => handleJson<{ restored: boolean }>(r));
