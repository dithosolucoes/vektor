import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  DEFAULT_NODE_GUARDRAILS,
  type AgentMemoryEntry,
  type DryRunReport,
  type DryRunSampleAction,
  type ExecutionActionKind,
  type ExecutionMode,
  type ExecutionRunLog,
  type ExecutionStateResponse,
  type ExecutionUsageStats,
  type NodeExecutionConfig,
  type NodeGuardrails,
  type UptimeCheckResult,
} from '../shared/executionTypes.ts';
import { EXECUTABLE_PLAYBOOKS } from '../shared/revenueIntelligence.ts';
import type { Funnel, FunnelNode, LeadRecord } from '../shared/types.ts';
import { isContactSuppressed, sendLeadMessage, validateSafeWebhookUrl } from './store.ts';
import { dispatchOperationalAlert } from './alertDispatcher.ts';
import { broadcastRealtimeEvent } from './realtimeHub.ts';

interface ExecutionStoreFile {
  globalKillSwitch: boolean;
  pausedFunnelIds: string[];
  nodeConfigs: Record<string, NodeExecutionConfig>;
  runs: ExecutionRunLog[];
  memory: AgentMemoryEntry[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const EXECUTION_FILE = path.join(DATA_DIR, 'vektor-execution.json');
const MAX_RUNS = 500;
const MAX_MEMORY = 200;

function readStore(): ExecutionStoreFile {
  try {
    if (fs.existsSync(EXECUTION_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(EXECUTION_FILE, 'utf8')) as Partial<ExecutionStoreFile>;
      return {
        globalKillSwitch: Boolean(parsed.globalKillSwitch),
        pausedFunnelIds: Array.isArray(parsed.pausedFunnelIds) ? parsed.pausedFunnelIds : [],
        nodeConfigs: parsed.nodeConfigs && typeof parsed.nodeConfigs === 'object' ? parsed.nodeConfigs : {},
        runs: Array.isArray(parsed.runs) ? parsed.runs : [],
        memory: Array.isArray(parsed.memory) ? parsed.memory : [],
      };
    }
  } catch {
    // ignore corrupt file
  }
  return {
    globalKillSwitch: false,
    pausedFunnelIds: [],
    nodeConfigs: {},
    runs: [],
    memory: [],
  };
}

function writeStore(store: ExecutionStoreFile): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${EXECUTION_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, EXECUTION_FILE);
}

function configKey(funnelId: string, nodeId: string): string {
  return `${funnelId}:${nodeId}`;
}

export function getNodeExecutionConfig(funnelId: string, nodeId: string): NodeExecutionConfig {
  const store = readStore();
  const existing = store.nodeConfigs[configKey(funnelId, nodeId)];
  if (existing) return existing;
  return {
    funnelId,
    nodeId,
    mode: 'simulate',
    actionKind: 'send_whatsapp_recovery',
    messageTemplate: 'Oi {{nome}}, vimos que você iniciou sua jornada e ficou uma etapa pendente. Posso ajudar?',
    scriptCode: `const elegiveis = leads.filter(l => !l.optOut);\nlog('Elegíveis encontrados: ' + elegiveis.length);\nreturn { elegiveis: elegiveis.length };`,
    estimatedCostPerLeadBRL: 0.12,
    expectedRecoveryRatePct: 12,
    guardrails: { ...DEFAULT_NODE_GUARDRAILS },
    updatedAt: new Date().toISOString(),
  };
}

export function saveNodeExecutionConfig(
  funnelId: string,
  nodeId: string,
  patch: Partial<Omit<NodeExecutionConfig, 'funnelId' | 'nodeId' | 'updatedAt'>>,
): NodeExecutionConfig {
  const store = readStore();
  const current = getNodeExecutionConfig(funnelId, nodeId);
  const nextGuardrails: NodeGuardrails = {
    ...current.guardrails,
    ...(patch.guardrails ?? {}),
    maxPerDay: Math.max(1, Math.min(50000, Math.round(Number(patch.guardrails?.maxPerDay ?? current.guardrails.maxPerDay) || 200))),
    maxPerHour: Math.max(1, Math.min(10000, Math.round(Number(patch.guardrails?.maxPerHour ?? current.guardrails.maxPerHour) || 40))),
    maxDailyBudgetBRL: Math.max(0, Math.min(500000, Number(patch.guardrails?.maxDailyBudgetBRL ?? current.guardrails.maxDailyBudgetBRL) || 0)),
    allowedStartHour: Math.max(0, Math.min(23, Math.floor(Number(patch.guardrails?.allowedStartHour ?? current.guardrails.allowedStartHour)))),
    allowedEndHour: Math.max(0, Math.min(23, Math.floor(Number(patch.guardrails?.allowedEndHour ?? current.guardrails.allowedEndHour)))),
    respectLgpdOptOut: patch.guardrails?.respectLgpdOptOut ?? current.guardrails.respectLgpdOptOut ?? true,
    weekdaysOnly: Boolean(patch.guardrails?.weekdaysOnly ?? current.guardrails.weekdaysOnly),
  };

  const next: NodeExecutionConfig = {
    ...current,
    ...patch,
    funnelId,
    nodeId,
    mode: (['simulate', 'approve', 'auto'].includes(String(patch.mode ?? current.mode))
      ? (patch.mode ?? current.mode)
      : 'simulate') as ExecutionMode,
    actionKind: (patch.actionKind ?? current.actionKind) as ExecutionActionKind,
    guardrails: nextGuardrails,
    updatedAt: new Date().toISOString(),
  };
  store.nodeConfigs[configKey(funnelId, nodeId)] = next;
  writeStore(store);
  return next;
}

export function setKillSwitch(input: { global?: boolean; funnelId?: string; paused?: boolean }): {
  globalKillSwitch: boolean;
  pausedFunnelIds: string[];
} {
  const store = readStore();
  if (typeof input.global === 'boolean') {
    store.globalKillSwitch = input.global;
  }
  if (input.funnelId && typeof input.paused === 'boolean') {
    const set = new Set(store.pausedFunnelIds);
    if (input.paused) set.add(input.funnelId);
    else set.delete(input.funnelId);
    store.pausedFunnelIds = Array.from(set);
  }
  writeStore(store);

  broadcastRealtimeEvent({
    type: 'alert:critical',
    funnelId: input.funnelId,
    title:
      typeof input.global === 'boolean'
        ? input.global
          ? 'Pausa de emergência ATIVADA (Global)'
          : 'Execuções retomadas (Global)'
        : input.paused
          ? 'Execuções pausadas neste funil'
          : 'Execuções retomadas neste funil',
  });

  return {
    globalKillSwitch: store.globalKillSwitch,
    pausedFunnelIds: store.pausedFunnelIds,
  };
}

export function computeUsageStats(store: ExecutionStoreFile): ExecutionUsageStats {
  let dryRuns = 0;
  let succeededRuns = 0;
  let awaitingApproval = 0;
  let blockedRuns = 0;
  let estimatedRecoveredBRL = 0;
  let totalDispatchCostBRL = 0;
  for (const r of store.runs) {
    if (r.status === 'dry_run') dryRuns += 1;
    else if (r.status === 'succeeded') {
      succeededRuns += 1;
      estimatedRecoveredBRL += r.estimatedReturnBRL || 0;
      totalDispatchCostBRL += r.costBRL || 0;
    } else if (r.status === 'awaiting_approval') awaitingApproval += 1;
    else if (r.status === 'blocked_guardrail' || r.status === 'blocked_kill_switch') blockedRuns += 1;
  }
  return {
    totalRuns: store.runs.length,
    dryRuns,
    succeededRuns,
    awaitingApproval,
    blockedRuns,
    estimatedRecoveredBRL: Number(estimatedRecoveredBRL.toFixed(2)),
    totalDispatchCostBRL: Number(totalDispatchCostBRL.toFixed(2)),
  };
}

export function getExecutionState(funnelId?: string): ExecutionStateResponse {
  const store = readStore();
  const runs = funnelId ? store.runs.filter((r) => r.funnelId === funnelId) : store.runs;
  const memory = funnelId ? store.memory.filter((m) => m.funnelId === funnelId) : store.memory;
  const configs = Object.values(store.nodeConfigs).filter((c) => !funnelId || c.funnelId === funnelId);
  return {
    globalKillSwitch: store.globalKillSwitch,
    pausedFunnelIds: store.pausedFunnelIds,
    stats: computeUsageStats(store),
    runs: runs.slice(0, 120),
    memory: memory.slice(0, 80),
    playbooks: EXECUTABLE_PLAYBOOKS,
    configs,
  };
}

const FORBIDDEN_SCRIPT_PATTERN =
  /\b(process|require|import|global|globalThis|Buffer|eval|Function|fetch|XMLHttpRequest|WebSocket|child_process|fs|http|https|net|os|dgram|__proto__|prototype|constructor)\b/;

/**
 * Restricted VM sandbox for owner-authored dry-run/helper scripts.
 * Blocks host globals, prototype escape tokens, disk/network access, and enforces strict timeout.
 * Note: for untrusted multi-tenant adversarial code, run inside a dedicated container worker.
 */
export function runSandboxedScript(
  code: string,
  contextData: {
    node: { id: string; label: string; type: string; visitors: number; conversionRate: number; revenue: number };
    leads: Array<{ id: string; name: string; value: number; optOut: boolean }>;
  },
  timeoutMs = 150,
): { ok: boolean; logs: string[]; result?: unknown; durationMs: number; error?: string } {
  const started = Date.now();
  const trimmed = String(code || '').trim();
  if (!trimmed) {
    return { ok: true, logs: [], result: null, durationMs: 0 };
  }
  if (trimmed.length > 8_000) {
    return { ok: false, logs: [], durationMs: 0, error: 'Script excede o limite de 8 KB.' };
  }
  if (FORBIDDEN_SCRIPT_PATTERN.test(trimmed)) {
    return {
      ok: false,
      logs: [],
      durationMs: 0,
      error: 'Script bloqueado pelo sandbox: uso de símbolo ou API restrita.',
    };
  }

  const logs: string[] = [];
  const sandboxBase = Object.create(null) as Record<string, unknown>;
  sandboxBase.node = Object.freeze({ ...contextData.node });
  sandboxBase.leads = Object.freeze(contextData.leads.map((l) => Object.freeze({ ...l })));
  sandboxBase.log = (...args: unknown[]) => {
    if (logs.length >= 25) return;
    logs.push(
      args
        .map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a)))
        .join(' ')
        .slice(0, 240),
    );
  };
  sandboxBase.Math = Math;
  sandboxBase.Number = Number;
  sandboxBase.String = String;
  sandboxBase.Boolean = Boolean;

  try {
    const context = vm.createContext(sandboxBase, {
      name: 'vektor-sandbox',
      codeGeneration: { strings: false, wasm: false },
    });
    const wrapped = `"use strict"; (function() {\n${trimmed}\n})()`;
    const script = new vm.Script(wrapped, { filename: 'sandbox-card-script.js' });
    const rawResult = script.runInContext(context, { timeout: Math.min(300, Math.max(20, timeoutMs)) });
    let safeResult: unknown = null;
    if (rawResult !== undefined) {
      safeResult = JSON.parse(JSON.stringify(rawResult));
    }
    return {
      ok: true,
      logs,
      result: safeResult,
      durationMs: Date.now() - started,
    };
  } catch (err) {
    return {
      ok: false,
      logs,
      durationMs: Date.now() - started,
      error: err instanceof Error ? err.message : 'Erro ao executar script no sandbox.',
    };
  }
}

function isWithinBusinessHours(guardrails: NodeGuardrails, now = new Date()): boolean {
  const day = now.getDay();
  if (guardrails.weekdaysOnly && (day === 0 || day === 6)) return false;
  const hour = now.getHours();
  if (guardrails.allowedStartHour <= guardrails.allowedEndHour) {
    return hour >= guardrails.allowedStartHour && hour <= guardrails.allowedEndHour;
  }
  return hour >= guardrails.allowedStartHour || hour <= guardrails.allowedEndHour;
}

function countRecentRunsForNode(store: ExecutionStoreFile, funnelId: string, nodeId: string): {
  lastHour: number;
  lastDay: number;
} {
  const now = Date.now();
  let lastHour = 0;
  let lastDay = 0;
  for (const r of store.runs) {
    if (r.funnelId !== funnelId || r.nodeId !== nodeId || r.status !== 'succeeded') continue;
    const age = now - new Date(r.createdAt).getTime();
    if (age <= 24 * 60 * 60 * 1000) lastDay += Math.max(1, r.affectedCount);
    if (age <= 60 * 60 * 1000) lastHour += Math.max(1, r.affectedCount);
  }
  return { lastHour, lastDay };
}

function getLeadsAtNode(funnel: Funnel, nodeId: string): LeadRecord[] {
  return (funnel.leads ?? []).filter((l) => l.currentNodeId === nodeId);
}

function estimateLeadTicket(funnel: Funnel, node: FunnelNode): number {
  const nodeTicket = node.metrics?.avgTicket ?? 0;
  if (nodeTicket > 0) return nodeTicket;
  for (const n of funnel.nodes ?? []) {
    if ((n.metrics?.conversions ?? 0) > 0 && (n.metrics?.revenue ?? 0) > 0) {
      return n.metrics.revenue / n.metrics.conversions;
    }
  }
  return 0;
}

export async function runSandboxDryRun(
  funnel: Funnel,
  nodeId: string,
  overrideConfig?: Partial<NodeExecutionConfig>,
  now = new Date(),
): Promise<DryRunReport> {
  const node = funnel.nodes.find((n) => n.id === nodeId);
  if (!node) throw new Error('Etapa não encontrada neste funil.');

  const base = getNodeExecutionConfig(funnel.id, nodeId);
  const cfg: NodeExecutionConfig = {
    ...base,
    ...overrideConfig,
    guardrails: {
      ...base.guardrails,
      ...(overrideConfig?.guardrails ?? {}),
    },
  };

  const leads = getLeadsAtNode(funnel, nodeId);
  const withinHours = isWithinBusinessHours(cfg.guardrails, now);
  const store = readStore();
  const recent = countRecentRunsForNode(store, funnel.id, nodeId);
  const remainingDay = Math.max(0, cfg.guardrails.maxPerDay - recent.lastDay);
  const remainingHour = Math.max(0, cfg.guardrails.maxPerHour - recent.lastHour);
  const maxAllowedNow = Math.min(remainingDay, remainingHour);

  let eligibleCount = 0;
  let blockedLgpdCount = 0;
  let outsideHoursCount = 0;
  let cappedCount = 0;
  const sampleActions: DryRunSampleAction[] = [];
  const safeLeadsForVm: Array<{ id: string; name: string; value: number; optOut: boolean }> = [];

  for (const lead of leads) {
    const suppressed =
      cfg.guardrails.respectLgpdOptOut &&
      (Boolean(lead.optedOut) ||
        Boolean(lead.anonymized) ||
        isContactSuppressed({ email: lead.email, phone: lead.phone, brandId: funnel.brandId }));
    safeLeadsForVm.push({
      id: lead.id,
      name: lead.name,
      value: Number(lead.dealValue ?? 0),
      optOut: suppressed,
    });

    let outcome: DryRunSampleAction['outcome'] = 'eligible';
    let detail = 'Pronto para executar';
    if (suppressed) {
      blockedLgpdCount += 1;
      outcome = 'blocked_lgpd';
      detail = 'Bloqueado por opt-out / lista de supressão LGPD';
    } else if (!withinHours) {
      outsideHoursCount += 1;
      outcome = 'outside_hours';
      detail = `Fora da janela permitida (${cfg.guardrails.allowedStartHour}h–${cfg.guardrails.allowedEndHour}h)`;
    } else if (eligibleCount >= maxAllowedNow) {
      cappedCount += 1;
      outcome = 'capped';
      detail = 'Retido pelo teto por hora/dia';
    } else {
      eligibleCount += 1;
    }

    if (sampleActions.length < 8) {
      sampleActions.push({ leadId: lead.id, leadName: lead.name, outcome, detail });
    }
  }

  const costPerLead = Math.max(0, Number(cfg.estimatedCostPerLeadBRL ?? 0.12));
  const recoveryPct = Math.max(0, Math.min(100, Number(cfg.expectedRecoveryRatePct ?? 12)));
  const avgTicket = estimateLeadTicket(funnel, node);
  const estimatedCostBRL = Number((eligibleCount * costPerLead).toFixed(2));
  const estimatedRecoveryBRL = Number(
    (eligibleCount * (recoveryPct / 100) * avgTicket).toFixed(2),
  );
  const projectedRoiMultiple =
    estimatedCostBRL > 0 ? Number((estimatedRecoveryBRL / estimatedCostBRL).toFixed(2)) : 0;

  const warnings: string[] = [];
  if (store.globalKillSwitch) warnings.push('Pausa de emergência global está ATIVADA.');
  if (store.pausedFunnelIds.includes(funnel.id)) warnings.push('Este funil está pausado pelo Kill Switch.');
  if (!withinHours) warnings.push(`Fora do horário permitido (${cfg.guardrails.allowedStartHour}h–${cfg.guardrails.allowedEndHour}h).`);
  if (leads.length === 0) warnings.push('Nenhum lead real posicionado nesta etapa agora (simulação rodou em vazio).');
  if (estimatedCostBRL > cfg.guardrails.maxDailyBudgetBRL && cfg.guardrails.maxDailyBudgetBRL > 0) {
    warnings.push(`Custo estimado (R$ ${estimatedCostBRL}) excede o teto diário (R$ ${cfg.guardrails.maxDailyBudgetBRL}).`);
  }

  let scriptPreview: DryRunReport['scriptPreview'];
  if (cfg.actionKind === 'custom_script' || (cfg.scriptCode && cfg.scriptCode.trim())) {
    const out = runSandboxedScript(cfg.scriptCode || '', {
      node: {
        id: node.id,
        label: node.label,
        type: node.type,
        visitors: node.metrics?.visitors ?? 0,
        conversionRate: node.metrics?.conversionRate ?? 0,
        revenue: node.metrics?.revenue ?? 0,
      },
      leads: safeLeadsForVm,
    });
    scriptPreview = {
      ok: out.ok,
      logs: out.logs,
      resultSummary: out.result !== undefined ? JSON.stringify(out.result).slice(0, 300) : undefined,
      durationMs: out.durationMs,
      error: out.error,
    };
  }

  return {
    funnelId: funnel.id,
    nodeId: node.id,
    nodeLabel: node.label,
    mode: cfg.mode,
    actionKind: cfg.actionKind,
    totalLeadsAtNode: leads.length,
    eligibleCount,
    blockedLgpdCount,
    outsideHoursCount,
    cappedCount,
    estimatedCostBRL,
    estimatedRecoveryBRL,
    projectedRoiMultiple,
    warnings,
    sampleActions,
    scriptPreview,
    executedAt: new Date().toISOString(),
  };
}

function appendRun(store: ExecutionStoreFile, run: ExecutionRunLog): ExecutionRunLog {
  store.runs.unshift(run);
  if (store.runs.length > MAX_RUNS) store.runs = store.runs.slice(0, MAX_RUNS);
  writeStore(store);
  return run;
}

export async function executeNodeAction(input: {
  funnel: Funnel;
  nodeId: string;
  actor: string;
  idempotencyKey?: string;
  forceApprove?: boolean;
  overrideConfig?: Partial<NodeExecutionConfig>;
}): Promise<{ run: ExecutionRunLog; deduplicated?: boolean; dryRun?: DryRunReport }> {
  const { funnel, nodeId, actor, idempotencyKey, forceApprove = false, overrideConfig } = input;
  const node = funnel.nodes.find((n) => n.id === nodeId);
  if (!node) throw new Error('Etapa não encontrada.');

  const store = readStore();
  if (idempotencyKey) {
    const existing = store.runs.find((r) => r.idempotencyKey === idempotencyKey && r.status !== 'dry_run');
    if (existing) {
      return { run: existing, deduplicated: true };
    }
  }

  const base = getNodeExecutionConfig(funnel.id, nodeId);
  const cfg: NodeExecutionConfig = {
    ...base,
    ...overrideConfig,
    guardrails: {
      ...base.guardrails,
      ...(overrideConfig?.guardrails ?? {}),
    },
  };

  const dryRun = await runSandboxDryRun(funnel, nodeId, overrideConfig);

  if (cfg.mode === 'simulate' && !forceApprove) {
    const run = appendRun(store, {
      id: `run-${crypto.randomBytes(5).toString('hex')}`,
      idempotencyKey,
      funnelId: funnel.id,
      funnelName: funnel.name,
      nodeId,
      nodeLabel: node.label,
      mode: cfg.mode,
      actionKind: cfg.actionKind,
      status: 'dry_run',
      summary: `Sandbox: ${dryRun.eligibleCount} elegível(is), ${dryRun.blockedLgpdCount} bloqueado(s) LGPD · retorno est. R$ ${dryRun.estimatedRecoveryBRL}.`,
      affectedCount: dryRun.eligibleCount,
      blockedCount: dryRun.blockedLgpdCount + dryRun.outsideHoursCount + dryRun.cappedCount,
      costBRL: dryRun.estimatedCostBRL,
      estimatedReturnBRL: dryRun.estimatedRecoveryBRL,
      actor,
      output: dryRun.scriptPreview as unknown as Record<string, unknown>,
      createdAt: new Date().toISOString(),
    });
    return { run, dryRun };
  }

  if (store.globalKillSwitch || store.pausedFunnelIds.includes(funnel.id)) {
    const run = appendRun(store, {
      id: `run-${crypto.randomBytes(5).toString('hex')}`,
      idempotencyKey,
      funnelId: funnel.id,
      funnelName: funnel.name,
      nodeId,
      nodeLabel: node.label,
      mode: cfg.mode,
      actionKind: cfg.actionKind,
      status: 'blocked_kill_switch',
      summary: store.globalKillSwitch
        ? 'Bloqueado pela pausa de emergência global (Kill Switch).'
        : 'Bloqueado: execuções pausadas neste funil.',
      affectedCount: 0,
      blockedCount: dryRun.totalLeadsAtNode,
      costBRL: 0,
      estimatedReturnBRL: 0,
      actor,
      createdAt: new Date().toISOString(),
    });
    return { run, dryRun };
  }

  if (cfg.mode === 'approve' && !forceApprove) {
    const run = appendRun(store, {
      id: `run-${crypto.randomBytes(5).toString('hex')}`,
      idempotencyKey,
      funnelId: funnel.id,
      funnelName: funnel.name,
      nodeId,
      nodeLabel: node.label,
      mode: cfg.mode,
      actionKind: cfg.actionKind,
      status: 'awaiting_approval',
      summary: `Aguardando aprovação: ${dryRun.eligibleCount} lead(s) elegível(is) · impacto est. R$ ${dryRun.estimatedRecoveryBRL}.`,
      affectedCount: dryRun.eligibleCount,
      blockedCount: dryRun.blockedLgpdCount,
      costBRL: dryRun.estimatedCostBRL,
      estimatedReturnBRL: dryRun.estimatedRecoveryBRL,
      actor,
      output: { warnings: dryRun.warnings, scriptPreview: dryRun.scriptPreview },
      createdAt: new Date().toISOString(),
    });
    void dispatchOperationalAlert({
      severity: 'info',
      event: 'critical_alert',
      title: `Aprovação pendente em “${node.label}”`,
      message: run.summary,
      funnelId: funnel.id,
      nodeId,
    });
    return { run, dryRun };
  }

  // Budget guardrail check before real execution
  if (cfg.guardrails.maxDailyBudgetBRL > 0 && dryRun.estimatedCostBRL > cfg.guardrails.maxDailyBudgetBRL) {
    const run = appendRun(store, {
      id: `run-${crypto.randomBytes(5).toString('hex')}`,
      idempotencyKey,
      funnelId: funnel.id,
      funnelName: funnel.name,
      nodeId,
      nodeLabel: node.label,
      mode: cfg.mode,
      actionKind: cfg.actionKind,
      status: 'blocked_guardrail',
      summary: `Bloqueado pela trava de orçamento: R$ ${dryRun.estimatedCostBRL} > teto R$ ${cfg.guardrails.maxDailyBudgetBRL}.`,
      affectedCount: 0,
      blockedCount: dryRun.eligibleCount,
      costBRL: 0,
      estimatedReturnBRL: 0,
      actor,
      createdAt: new Date().toISOString(),
    });
    return { run, dryRun };
  }

  try {
    let summary = '';
    let output: Record<string, unknown> = {};
    let affected = dryRun.eligibleCount;

    if (cfg.actionKind === 'custom_script') {
      const scriptRes = dryRun.scriptPreview;
      if (scriptRes && !scriptRes.ok) {
        throw new Error(scriptRes.error || 'Falha no script isolado.');
      }
      summary = `Script isolado executado (${scriptRes?.durationMs ?? 0}ms)${scriptRes?.resultSummary ? `: ${scriptRes.resultSummary}` : '.'}`;
      output = { scriptPreview: scriptRes };
    } else if (cfg.actionKind === 'webhook_call') {
      if (!cfg.webhookUrl?.trim()) throw new Error('Informe a URL do webhook.');
      const safe = validateSafeWebhookUrl(cfg.webhookUrl.trim());
      if (!safe) throw new Error('URL do webhook bloqueada pela política de segurança.');
      const res = await fetch(safe, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(5_000),
        body: JSON.stringify({
          source: 'vektorfunnel-execution',
          funnelId: funnel.id,
          nodeId,
          nodeLabel: node.label,
          eligibleLeads: dryRun.eligibleCount,
          estimatedRecoveryBRL: dryRun.estimatedRecoveryBRL,
          actor,
        }),
      });
      if (!res.ok) throw new Error(`Webhook retornou HTTP ${res.status}.`);
      summary = `Webhook disparado com sucesso (HTTP ${res.status}).`;
      output = { httpStatus: res.status };
    } else if (cfg.actionKind === 'send_whatsapp_recovery') {
      let logged = 0;
      const storeSnapshot = readStore();
      const recent = countRecentRunsForNode(storeSnapshot, funnel.id, nodeId);
      const maxAllowedNow = Math.min(
        Math.max(0, cfg.guardrails.maxPerDay - recent.lastDay),
        Math.max(0, cfg.guardrails.maxPerHour - recent.lastHour),
      );
      const withinHours = isWithinBusinessHours(cfg.guardrails, new Date());
      const template =
        cfg.messageTemplate || 'Olá {{nome}}, seguimos à disposição para finalizar sua etapa.';
      if (withinHours && maxAllowedNow > 0) {
        const nodeLeads = getLeadsAtNode(funnel, nodeId);
        for (const lead of nodeLeads) {
          if (logged >= maxAllowedNow) break;
          const suppressed =
            cfg.guardrails.respectLgpdOptOut &&
            (Boolean(lead.optedOut) ||
              Boolean(lead.anonymized) ||
              isContactSuppressed({ email: lead.email, phone: lead.phone, brandId: funnel.brandId }));
          if (suppressed) continue;
          const text = template
            .replace(/\{\{nome\}\}/gi, lead.name)
            .replace(/\{\{etapa\}\}/gi, node.label);
          await sendLeadMessage(funnel.id, lead.id, {
            text,
            channel: 'whatsapp',
            sender: `Execução: ${node.label}`,
          });
          logged += 1;
        }
      }
      affected = logged;
      summary = `Recuperação registrada para ${logged} lead(s) elegível(is) (${dryRun.blockedLgpdCount} protegido(s) por LGPD).`;
    } else {
      await dispatchOperationalAlert({
        severity: cfg.actionKind === 'pause_campaign_alert' ? 'critical' : 'warning',
        event: 'critical_alert',
        title:
          cfg.actionKind === 'pause_campaign_alert'
            ? `Alerta de verba: ${node.label}`
            : `Escalonamento SLA: ${node.label}`,
        message: `${dryRun.eligibleCount} lead(s) sinalizado(s) por ${actor}.`,
        funnelId: funnel.id,
        nodeId,
      });
      summary = `Alerta operacional disparado para “${node.label}” (${dryRun.eligibleCount} lead(s) no alvo).`;
    }

    const run = appendRun(store, {
      id: `run-${crypto.randomBytes(5).toString('hex')}`,
      idempotencyKey,
      funnelId: funnel.id,
      funnelName: funnel.name,
      nodeId,
      nodeLabel: node.label,
      mode: cfg.mode,
      actionKind: cfg.actionKind,
      status: 'succeeded',
      summary,
      affectedCount: affected,
      blockedCount: dryRun.blockedLgpdCount,
      costBRL: dryRun.estimatedCostBRL,
      estimatedReturnBRL: dryRun.estimatedRecoveryBRL,
      actor,
      decidedBy: forceApprove ? actor : undefined,
      decidedAt: forceApprove ? new Date().toISOString() : undefined,
      output,
      createdAt: new Date().toISOString(),
    });
    return { run, dryRun };
  } catch (err) {
    const run = appendRun(store, {
      id: `run-${crypto.randomBytes(5).toString('hex')}`,
      idempotencyKey,
      funnelId: funnel.id,
      funnelName: funnel.name,
      nodeId,
      nodeLabel: node.label,
      mode: cfg.mode,
      actionKind: cfg.actionKind,
      status: 'failed',
      summary: err instanceof Error ? err.message : 'Falha na execução.',
      affectedCount: 0,
      blockedCount: 0,
      costBRL: 0,
      estimatedReturnBRL: 0,
      actor,
      createdAt: new Date().toISOString(),
    });
    return { run, dryRun };
  }
}

export async function decideExecutionRun(input: {
  runId: string;
  decision: 'approve' | 'reject';
  actor: string;
  resolveFunnel: (id: string) => Promise<Funnel | null>;
}): Promise<ExecutionRunLog | null> {
  const store = readStore();
  const idx = store.runs.findIndex((r) => r.id === input.runId);
  if (idx < 0) return null;
  const run = store.runs[idx];
  if (run.status !== 'awaiting_approval') return run;

  if (input.decision === 'reject') {
    run.status = 'rejected';
    run.decidedBy = input.actor;
    run.decidedAt = new Date().toISOString();
    run.summary = `Recusado por ${input.actor}.`;
    writeStore(store);
    return run;
  }

  const funnel = await input.resolveFunnel(run.funnelId);
  if (!funnel) {
    run.status = 'failed';
    run.summary = 'Funil não encontrado ao aprovar.';
    writeStore(store);
    return run;
  }
  const executed = await executeNodeAction({
    funnel,
    nodeId: run.nodeId,
    actor: input.actor,
    forceApprove: true,
  });
  const latest = readStore();
  const target = latest.runs.find((r) => r.id === run.id);
  if (target) {
    target.status = executed.run.status === 'succeeded' ? 'succeeded' : executed.run.status;
    target.decidedBy = input.actor;
    target.decidedAt = new Date().toISOString();
    target.summary = `Aprovado por ${input.actor} → ${executed.run.summary}`;
    writeStore(latest);
    return target;
  }
  return executed.run;
}

export function addAgentMemoryEntry(
  input: Omit<AgentMemoryEntry, 'id' | 'createdAt'>,
): AgentMemoryEntry {
  const store = readStore();
  const entry: AgentMemoryEntry = {
    id: `mem-${crypto.randomBytes(5).toString('hex')}`,
    ...input,
    label: input.label.trim().slice(0, 140),
    note: input.note.trim().slice(0, 1000),
    createdAt: new Date().toISOString(),
  };
  store.memory.unshift(entry);
  if (store.memory.length > MAX_MEMORY) store.memory = store.memory.slice(0, MAX_MEMORY);
  writeStore(store);
  return entry;
}

export async function checkUptimeForFunnelPages(funnel: Funnel): Promise<UptimeCheckResult[]> {
  const results: UptimeCheckResult[] = [];
  for (const node of funnel.nodes ?? []) {
    const rawUrl = node.url?.trim() || node.dossier?.pageUrl?.trim();
    if (!rawUrl) continue;
    const safeUrl = validateSafeWebhookUrl(rawUrl);
    const checkedAt = new Date().toISOString();
    if (!safeUrl) {
      results.push({
        nodeId: node.id,
        nodeLabel: node.label,
        url: rawUrl,
        status: 'skipped',
        error: 'URL interna ou inválida ignorada por segurança.',
        checkedAt,
      });
      continue;
    }
    const started = Date.now();
    try {
      const res = await fetch(safeUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(5_000),
      });
      const latencyMs = Date.now() - started;
      const status =
        res.status >= 500 || res.status === 404
          ? 'down'
          : res.status >= 400 || latencyMs > 3000
            ? 'degraded'
            : 'online';
      results.push({
        nodeId: node.id,
        nodeLabel: node.label,
        url: safeUrl,
        status,
        httpCode: res.status,
        latencyMs,
        checkedAt,
      });
    } catch (err) {
      results.push({
        nodeId: node.id,
        nodeLabel: node.label,
        url: safeUrl,
        status: 'down',
        latencyMs: Date.now() - started,
        error: err instanceof Error ? err.message : 'Timeout ou erro de conexão.',
        checkedAt,
      });
    }
  }
  return results;
}
