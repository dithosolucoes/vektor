import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  EXECUTABLE_PLAYBOOKS,
  buildExecutiveReportMarkdown,
  computeNetProfitSummary,
  detectRevenueLeaks,
  evaluateAbTestWinner,
  projectWhatIfScenario,
} from '../src/shared/revenueIntelligence.ts';
import {
  addAgentMemoryEntry,
  decideExecutionRun,
  executeNodeAction,
  getExecutionState,
  runSandboxDryRun,
  runSandboxedScript,
  saveNodeExecutionConfig,
  setKillSwitch,
} from '../src/server/executionEngine.ts';
import type { Funnel } from '../src/shared/types.ts';

const EXEC_FILE = path.resolve(process.cwd(), 'data/vektor-execution.json');
let originalContent: string | null = null;

function makeTestFunnel(): Funnel {
  const now = new Date().toISOString();
  return {
    id: 'fnl-exec-test',
    name: 'Funil Teste Execução',
    description: 'Funil sintético para testes unitários',
    category: 'perpetuo',
    status: 'ativo',
    mode: 'live',
    currency: 'BRL',
    zones: [],
    nodes: [
      {
        id: 'n-ads',
        type: 'meta_ads',
        category: 'traffic',
        label: 'Meta Ads Principal',
        x: 0,
        y: 0,
        metrics: { visitors: 1000, conversions: 200, conversionRate: 20, cost: 2000, revenue: 0 },
      },
      {
        id: 'n-checkout',
        type: 'checkout',
        category: 'sales',
        label: 'Checkout Pix',
        x: 300,
        y: 0,
        metrics: {
          visitors: 200,
          conversions: 20,
          conversionRate: 10,
          cost: 0,
          revenue: 10000,
          avgTicket: 500,
        },
      },
    ],
    edges: [{ id: 'e-1', source: 'n-ads', target: 'n-checkout', conversionRate: 20, volume: 200 }],
    leads: [
      {
        id: 'ld-1',
        funnelId: 'fnl-exec-test',
        name: 'Maria',
        email: 'maria@exemplo.test',
        phone: '11999990001',
        currentNodeId: 'n-checkout',
        stageStatus: 'aguardando_pagamento',
        classification: 'quente',
        owner: 'Comercial',
        nextStep: 'Recuperar Pix',
        dealValue: 500,
        source: 'meta',
        optedOut: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'ld-2',
        funnelId: 'fnl-exec-test',
        name: 'João OptOut',
        email: 'joao@exemplo.test',
        phone: '11999990002',
        currentNodeId: 'n-checkout',
        stageStatus: 'aguardando_pagamento',
        classification: 'morno',
        owner: 'Comercial',
        nextStep: 'Respeitar opt-out',
        dealValue: 500,
        source: 'meta',
        optedOut: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    variations: [],
    versions: [],
    documents: [],
    recentEvents: [],
    createdAt: now,
    updatedAt: now,
  };
}

describe('Execution Engine, Sandbox & Revenue Intelligence', () => {
  beforeEach(() => {
    if (originalContent === null && fs.existsSync(EXEC_FILE)) {
      originalContent = fs.readFileSync(EXEC_FILE, 'utf8');
    }
    if (fs.existsSync(EXEC_FILE)) {
      fs.unlinkSync(EXEC_FILE);
    }
  });

  afterAll(() => {
    if (originalContent !== null) {
      fs.mkdirSync(path.dirname(EXEC_FILE), { recursive: true });
      fs.writeFileSync(EXEC_FILE, originalContent, 'utf8');
    } else if (fs.existsSync(EXEC_FILE)) {
      fs.unlinkSync(EXEC_FILE);
    }
  });

  it('blocks restricted globals, prototype escapes, and infinite loops in script sandbox', () => {
    const blockedProc = runSandboxedScript('return process.env;', {
      node: { id: 'n1', label: 'N1', type: 'checkout', visitors: 10, conversionRate: 5, revenue: 100 },
      leads: [],
    });
    expect(blockedProc.ok).toBe(false);
    expect(blockedProc.error).toContain('bloqueado');

    const blockedProto = runSandboxedScript('return ({}).constructor.constructor("return 1")();', {
      node: { id: 'n1', label: 'N1', type: 'checkout', visitors: 10, conversionRate: 5, revenue: 100 },
      leads: [],
    });
    expect(blockedProto.ok).toBe(false);

    const timedOut = runSandboxedScript(
      'while (true) {}',
      {
        node: { id: 'n1', label: 'N1', type: 'checkout', visitors: 10, conversionRate: 5, revenue: 100 },
        leads: [],
      },
      40,
    );
    expect(timedOut.ok).toBe(false);

    const valid = runSandboxedScript(
      "const ok = leads.filter(l => !l.optOut); log('count=' + ok.length); return { total: ok.length };",
      {
        node: { id: 'n1', label: 'N1', type: 'checkout', visitors: 10, conversionRate: 5, revenue: 100 },
        leads: [
          { id: '1', name: 'A', value: 100, optOut: false },
          { id: '2', name: 'B', value: 200, optOut: true },
        ],
      },
    );
    expect(valid.ok).toBe(true);
    expect(valid.result).toEqual({ total: 1 });
    expect(valid.logs).toEqual(['count=1']);
  });

  it('respects LGPD opt-out and business hours during Sandbox dry-run', async () => {
    const funnel = makeTestFunnel();
    saveNodeExecutionConfig(funnel.id, 'n-checkout', {
      mode: 'simulate',
      actionKind: 'send_whatsapp_recovery',
      estimatedCostPerLeadBRL: 0.5,
      expectedRecoveryRatePct: 20,
      guardrails: {
        maxPerDay: 100,
        maxPerHour: 50,
        maxDailyBudgetBRL: 100,
        allowedStartHour: 8,
        allowedEndHour: 18,
        weekdaysOnly: false,
        respectLgpdOptOut: true,
      },
    });

    const businessTime = new Date(2026, 0, 15, 11, 0, 0);
    const reportOk = await runSandboxDryRun(funnel, 'n-checkout', undefined, businessTime);
    expect(reportOk.totalLeadsAtNode).toBe(2);
    expect(reportOk.eligibleCount).toBe(1);
    expect(reportOk.blockedLgpdCount).toBe(1);
    expect(reportOk.estimatedCostBRL).toBe(0.5);
    expect(reportOk.estimatedRecoveryBRL).toBe(100);

    const nightTime = new Date(2026, 0, 15, 23, 0, 0);
    const reportNight = await runSandboxDryRun(funnel, 'n-checkout', undefined, nightTime);
    expect(reportNight.eligibleCount).toBe(0);
    expect(reportNight.outsideHoursCount).toBe(1);
  });

  it('enforces Kill Switch, approval mode, idempotency, and budget guardrails', async () => {
    const funnel = makeTestFunnel();
    saveNodeExecutionConfig(funnel.id, 'n-checkout', {
      mode: 'approve',
      actionKind: 'custom_script',
      scriptCode: 'return { ok: true };',
      estimatedCostPerLeadBRL: 1,
      guardrails: {
        maxPerDay: 50,
        maxPerHour: 50,
        maxDailyBudgetBRL: 100,
        allowedStartHour: 0,
        allowedEndHour: 23,
        weekdaysOnly: false,
        respectLgpdOptOut: true,
      },
    });

    // Approval queue + idempotency dedupe
    const first = await executeNodeAction({
      funnel,
      nodeId: 'n-checkout',
      actor: 'Dono',
      idempotencyKey: 'idem-1',
    });
    expect(first.run.status).toBe('awaiting_approval');

    const dupe = await executeNodeAction({
      funnel,
      nodeId: 'n-checkout',
      actor: 'Dono',
      idempotencyKey: 'idem-1',
    });
    expect(dupe.deduplicated).toBe(true);
    expect(dupe.run.id).toBe(first.run.id);

    const approved = await decideExecutionRun({
      runId: first.run.id,
      decision: 'approve',
      actor: 'Dono',
      resolveFunnel: async () => funnel,
    });
    expect(approved?.status).toBe('succeeded');

    // Kill Switch blocks execution
    setKillSwitch({ global: true });
    const blockedKill = await executeNodeAction({
      funnel,
      nodeId: 'n-checkout',
      actor: 'Dono',
      idempotencyKey: 'idem-kill',
    });
    expect(blockedKill.run.status).toBe('blocked_kill_switch');
    setKillSwitch({ global: false });

    // Budget guardrail blocks auto mode when estimated cost exceeds cap
    saveNodeExecutionConfig(funnel.id, 'n-checkout', {
      mode: 'auto',
      estimatedCostPerLeadBRL: 250,
      guardrails: {
        maxPerDay: 50,
        maxPerHour: 50,
        maxDailyBudgetBRL: 50,
        allowedStartHour: 0,
        allowedEndHour: 23,
        weekdaysOnly: false,
        respectLgpdOptOut: true,
      },
    });
    const blockedBudget = await executeNodeAction({
      funnel,
      nodeId: 'n-checkout',
      actor: 'Dono',
      idempotencyKey: 'idem-budget',
    });
    expect(blockedBudget.run.status).toBe('blocked_guardrail');
  });

  it('computes revenue leaks, net profit, what-if projections, A/B Z-test, memory, playbooks, and executive report', () => {
    const funnel = makeTestFunnel();
    const profit = computeNetProfitSummary(funnel);
    expect(profit.grossRevenueBRL).toBe(10000);
    expect(profit.adSpendBRL).toBe(2000);
    expect(profit.netProfitBRL).toBeLessThan(profit.grossRevenueBRL);
    expect(profit.realRoas).toBeGreaterThan(0);

    const proj30 = projectWhatIfScenario(funnel, {
      days: 30,
      spendMultiplier: 1.5,
      conversionLiftPct: 20,
    });
    expect(proj30.days).toBe(30);
    expect(proj30.projectedRevenueBRL).toBeGreaterThan(proj30.baselineRevenueBRL);

    const leaks = detectRevenueLeaks(funnel);
    expect(Array.isArray(leaks)).toBe(true);

    const abWin = evaluateAbTestWinner({
      variationId: 'v1',
      name: 'Nova Headline',
      visitorsA: 1000,
      conversionsA: 50,
      visitorsB: 1000,
      conversionsB: 95,
    });
    expect(abWin.winner).toBe('variation');
    expect(abWin.confidencePct).toBeGreaterThanOrEqual(95);

    const abUnclear = evaluateAbTestWinner({
      variationId: 'v2',
      name: 'Cor do Botão',
      visitorsA: 30,
      conversionsA: 3,
      visitorsB: 30,
      conversionsB: 4,
    });
    expect(abUnclear.winner).toBe('inconclusive');

    expect(EXECUTABLE_PLAYBOOKS.length).toBeGreaterThanOrEqual(4);
    const md = buildExecutiveReportMarkdown(funnel);
    expect(md).toContain(funnel.name);

    const mem = addAgentMemoryEntry({
      funnelId: funnel.id,
      kind: 'win',
      label: 'Áudio 19h recuperou Pix',
      note: 'Subiu conversão em 14%.',
    });
    expect(mem.id).toMatch(/^mem-/);
    expect(getExecutionState(funnel.id).memory.some((m) => m.id === mem.id)).toBe(true);
  });
});
