export type ExecutionMode = 'simulate' | 'approve' | 'auto';

export type ExecutionActionKind =
  | 'send_whatsapp_recovery'
  | 'advance_stage'
  | 'webhook_call'
  | 'sla_escalation'
  | 'pause_campaign_alert'
  | 'custom_script';

export type ExecutionRunStatus =
  | 'dry_run'
  | 'awaiting_approval'
  | 'succeeded'
  | 'blocked_guardrail'
  | 'blocked_kill_switch'
  | 'rejected'
  | 'failed';

export interface NodeGuardrails {
  maxPerDay: number;
  maxPerHour: number;
  maxDailyBudgetBRL: number;
  allowedStartHour: number; // 0-23
  allowedEndHour: number; // 0-23
  weekdaysOnly: boolean;
  respectLgpdOptOut: boolean;
}

export const DEFAULT_NODE_GUARDRAILS: NodeGuardrails = {
  maxPerDay: 200,
  maxPerHour: 40,
  maxDailyBudgetBRL: 500,
  allowedStartHour: 8,
  allowedEndHour: 20,
  weekdaysOnly: false,
  respectLgpdOptOut: true,
};

export interface NodeExecutionConfig {
  funnelId: string;
  nodeId: string;
  mode: ExecutionMode;
  actionKind: ExecutionActionKind;
  messageTemplate?: string;
  webhookUrl?: string;
  targetNodeId?: string;
  scriptCode?: string;
  estimatedCostPerLeadBRL?: number;
  expectedRecoveryRatePct?: number;
  guardrails: NodeGuardrails;
  updatedAt: string;
}

export interface DryRunSampleAction {
  leadId: string;
  leadName: string;
  outcome: 'eligible' | 'blocked_lgpd' | 'outside_hours' | 'capped';
  detail: string;
}

export interface DryRunReport {
  funnelId: string;
  nodeId: string;
  nodeLabel: string;
  mode: ExecutionMode;
  actionKind: ExecutionActionKind;
  totalLeadsAtNode: number;
  eligibleCount: number;
  blockedLgpdCount: number;
  outsideHoursCount: number;
  cappedCount: number;
  estimatedCostBRL: number;
  estimatedRecoveryBRL: number;
  projectedRoiMultiple: number;
  warnings: string[];
  sampleActions: DryRunSampleAction[];
  scriptPreview?: {
    ok: boolean;
    logs: string[];
    resultSummary?: string;
    durationMs: number;
    error?: string;
  };
  executedAt: string;
}

export interface ExecutionRunLog {
  id: string;
  idempotencyKey?: string;
  funnelId: string;
  funnelName?: string;
  nodeId: string;
  nodeLabel: string;
  mode: ExecutionMode;
  actionKind: ExecutionActionKind;
  status: ExecutionRunStatus;
  summary: string;
  affectedCount: number;
  blockedCount: number;
  costBRL: number;
  estimatedReturnBRL: number;
  actor: string;
  decidedBy?: string;
  decidedAt?: string;
  output?: Record<string, unknown>;
  createdAt: string;
}

export interface AgentMemoryEntry {
  id: string;
  funnelId: string;
  brandId?: string;
  nodeId?: string;
  kind: 'win' | 'loss' | 'insight';
  label: string;
  conversionDeltaPct?: number;
  revenueDeltaBRL?: number;
  hourBucket?: string;
  note: string;
  createdAt: string;
}

export interface RevenueLeakAlert {
  id: string;
  funnelId: string;
  funnelName: string;
  nodeId: string;
  nodeLabel: string;
  severity: 'warning' | 'critical';
  currentRatePct: number;
  expectedRatePct: number;
  dropPct: number;
  estimatedLostBRL: number;
  reason: string;
  recommendedAction: string;
  recommendedActionKind: ExecutionActionKind;
}

export interface NetProfitSummary {
  grossRevenueBRL: number;
  adSpendBRL: number;
  platformFeesBRL: number;
  refundsBRL: number;
  dispatchCostBRL: number;
  aiCostBRL: number;
  totalCostsBRL: number;
  netProfitBRL: number;
  realRoas: number;
  netMarginPct: number;
}

export interface WhatIfProjection {
  days: number;
  spendMultiplier: number;
  conversionLiftPct: number;
  baselineRevenueBRL: number;
  baselineNetBRL: number;
  projectedRevenueBRL: number;
  projectedSpendBRL: number;
  projectedNetBRL: number;
  deltaNetBRL: number;
}

export interface AbTestDecision {
  variationId: string;
  name: string;
  rateControlPct: number;
  rateVariationPct: number;
  liftPct: number;
  zScore: number;
  pValue: number;
  confidencePct: number;
  winner: 'control' | 'variation' | 'inconclusive';
}

export interface UptimeCheckResult {
  nodeId: string;
  nodeLabel: string;
  url: string;
  status: 'online' | 'degraded' | 'down' | 'skipped';
  httpCode?: number;
  latencyMs?: number;
  error?: string;
  checkedAt: string;
}

export interface ExecutablePlaybook {
  id: string;
  title: string;
  subtitle: string;
  category: 'recovery' | 'sales_sla' | 'retention' | 'safety';
  estimatedImpactLabel: string;
  actionKind: ExecutionActionKind;
  recommendedMode: ExecutionMode;
  messageTemplate: string;
  scriptCode: string;
  guardrails: NodeGuardrails;
  checklist: string[];
}

export interface ExecutionUsageStats {
  totalRuns: number;
  dryRuns: number;
  succeededRuns: number;
  awaitingApproval: number;
  blockedRuns: number;
  estimatedRecoveredBRL: number;
  totalDispatchCostBRL: number;
}

export interface ExecutionStateResponse {
  globalKillSwitch: boolean;
  pausedFunnelIds: string[];
  stats: ExecutionUsageStats;
  runs: ExecutionRunLog[];
  memory: AgentMemoryEntry[];
  playbooks: ExecutablePlaybook[];
  configs: NodeExecutionConfig[];
}
