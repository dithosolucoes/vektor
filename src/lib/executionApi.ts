import type {
  AbTestDecision,
  AgentMemoryEntry,
  DryRunReport,
  ExecutionRunLog,
  ExecutionStateResponse,
  NetProfitSummary,
  NodeExecutionConfig,
  RevenueLeakAlert,
  UptimeCheckResult,
  WhatIfProjection,
} from '../shared/executionTypes.ts';
import { getSessionToken } from './productionApi.ts';

function headers(): HeadersInit {
  const token = getSessionToken();
  return {
    'Content-Type': 'application/json',
    'X-Workspace-Client': 'vektor-ui',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function parse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Erro HTTP ${res.status}`);
  }
  return data as T;
}

export async function fetchExecutionStateApi(funnelId?: string): Promise<ExecutionStateResponse> {
  const qs = funnelId ? `?funnelId=${encodeURIComponent(funnelId)}` : '';
  return parse(await fetch(`/api/v1/execution/state${qs}`, { headers: headers() }));
}

export async function setKillSwitchApi(input: {
  global?: boolean;
  funnelId?: string;
  paused?: boolean;
}): Promise<{ globalKillSwitch: boolean; pausedFunnelIds: string[] }> {
  return parse(
    await fetch('/api/v1/execution/kill-switch', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(input),
    }),
  );
}

export async function fetchNodeExecutionConfigApi(
  funnelId: string,
  nodeId: string,
): Promise<NodeExecutionConfig> {
  const data = await parse<{ config: NodeExecutionConfig }>(
    await fetch(
      `/api/v1/execution/config/${encodeURIComponent(funnelId)}/${encodeURIComponent(nodeId)}`,
      { headers: headers() },
    ),
  );
  return data.config;
}

export async function saveNodeExecutionConfigApi(
  funnelId: string,
  nodeId: string,
  patch: Partial<NodeExecutionConfig>,
): Promise<NodeExecutionConfig> {
  const data = await parse<{ config: NodeExecutionConfig }>(
    await fetch(
      `/api/v1/execution/config/${encodeURIComponent(funnelId)}/${encodeURIComponent(nodeId)}`,
      {
        method: 'PUT',
        headers: headers(),
        body: JSON.stringify(patch),
      },
    ),
  );
  return data.config;
}

export async function runSandboxDryRunApi(
  funnelId: string,
  nodeId: string,
  overrideConfig?: Partial<NodeExecutionConfig>,
): Promise<DryRunReport> {
  const data = await parse<{ report: DryRunReport }>(
    await fetch('/api/v1/execution/dry-run', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ funnelId, nodeId, overrideConfig }),
    }),
  );
  return data.report;
}

export async function executeNodeActionApi(
  funnelId: string,
  nodeId: string,
  overrideConfig?: Partial<NodeExecutionConfig>,
  idempotencyKey?: string,
): Promise<{ run: ExecutionRunLog; dryRun?: DryRunReport; deduplicated?: boolean }> {
  return parse(
    await fetch('/api/v1/execution/run', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ funnelId, nodeId, overrideConfig, idempotencyKey }),
    }),
  );
}

export async function decideExecutionRunApi(
  runId: string,
  decision: 'approve' | 'reject',
): Promise<ExecutionRunLog> {
  const data = await parse<{ run: ExecutionRunLog }>(
    await fetch(`/api/v1/execution/runs/${encodeURIComponent(runId)}/decision`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ decision }),
    }),
  );
  return data.run;
}

export async function fetchFunnelIntelligenceApi(
  funnelId: string,
  params?: { spendMultiplier?: number; conversionLiftPct?: number },
): Promise<{
  leaks: RevenueLeakAlert[];
  profit: NetProfitSummary;
  whatIf7d: WhatIfProjection;
  whatIf30d: WhatIfProjection;
  abDecisions: AbTestDecision[];
}> {
  const qs = new URLSearchParams();
  if (params?.spendMultiplier !== undefined) qs.set('spendMultiplier', String(params.spendMultiplier));
  if (params?.conversionLiftPct !== undefined) qs.set('conversionLiftPct', String(params.conversionLiftPct));
  return parse(
    await fetch(`/api/v1/execution/intelligence/${encodeURIComponent(funnelId)}?${qs.toString()}`, {
      headers: headers(),
    }),
  );
}

export async function checkFunnelUptimeApi(funnelId: string): Promise<UptimeCheckResult[]> {
  const data = await parse<{ checks: UptimeCheckResult[] }>(
    await fetch(`/api/v1/execution/uptime/${encodeURIComponent(funnelId)}`, {
      method: 'POST',
      headers: headers(),
    }),
  );
  return data.checks;
}

export async function addAgentMemoryApi(
  input: Omit<AgentMemoryEntry, 'id' | 'createdAt'>,
): Promise<AgentMemoryEntry> {
  const data = await parse<{ entry: AgentMemoryEntry }>(
    await fetch('/api/v1/execution/memory', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(input),
    }),
  );
  return data.entry;
}

export async function applyExecutablePlaybookApi(
  funnelId: string,
  nodeId: string,
  playbookId: string,
): Promise<NodeExecutionConfig> {
  const data = await parse<{ config: NodeExecutionConfig }>(
    await fetch('/api/v1/execution/playbooks/apply', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ funnelId, nodeId, playbookId }),
    }),
  );
  return data.config;
}

export async function fetchExecutiveReportApi(funnelId: string): Promise<{ markdown: string }> {
  return parse(
    await fetch(`/api/v1/execution/executive-report/${encodeURIComponent(funnelId)}`, {
      headers: headers(),
    }),
  );
}
