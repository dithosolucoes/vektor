import type { Express, RequestHandler } from 'express';
import { getFunnel } from './store.ts';
import { canUserMutateFunnels, resolveUserFromRequest, userCanAccessFunnel } from './auth.ts';
import {
  addAgentMemoryEntry,
  checkUptimeForFunnelPages,
  decideExecutionRun,
  executeNodeAction,
  getExecutionState,
  getNodeExecutionConfig,
  runSandboxDryRun,
  runSandboxedScript,
  saveNodeExecutionConfig,
  setKillSwitch,
} from './executionEngine.ts';
import {
  EXECUTABLE_PLAYBOOKS,
  buildExecutiveReportMarkdown,
  computeNetProfitSummary,
  detectRevenueLeaks,
  evaluateAbTestWinner,
  projectWhatIfScenario,
} from '../shared/revenueIntelligence.ts';

type RequireScopeFn = (scope?: string) => RequestHandler;

export function registerExecutionRoutes(app: Express, requireScope: RequireScopeFn): void {
  app.get('/api/v1/execution/state', requireScope('funnels:read'), (req, res) => {
    const funnelId =
      typeof req.query.funnelId === 'string' && req.query.funnelId.trim()
        ? req.query.funnelId.trim()
        : undefined;
    res.json(getExecutionState(funnelId));
  });

  app.post('/api/v1/execution/kill-switch', requireScope('funnels:write'), (req, res) => {
    const user = resolveUserFromRequest(req);
    if (user && !canUserMutateFunnels(user)) {
      res.status(403).json({ error: 'Sem permissão para alterar a pausa de emergência.' });
      return;
    }
    const next = setKillSwitch({
      global: typeof req.body?.global === 'boolean' ? req.body.global : undefined,
      funnelId: typeof req.body?.funnelId === 'string' ? req.body.funnelId : undefined,
      paused: typeof req.body?.paused === 'boolean' ? req.body.paused : undefined,
    });
    res.json(next);
  });

  app.get('/api/v1/execution/config/:funnelId/:nodeId', requireScope('funnels:read'), async (req, res) => {
    const funnel = await getFunnel(String(req.params.funnelId));
    const user = resolveUserFromRequest(req);
    if (user && funnel && !userCanAccessFunnel(user, funnel)) {
      res.status(403).json({ error: 'Sem permissão neste funil.' });
      return;
    }
    res.json({ config: getNodeExecutionConfig(String(req.params.funnelId), String(req.params.nodeId)) });
  });

  app.put('/api/v1/execution/config/:funnelId/:nodeId', requireScope('funnels:write'), async (req, res) => {
    const funnel = await getFunnel(String(req.params.funnelId));
    const user = resolveUserFromRequest(req);
    if (user && ((funnel && !userCanAccessFunnel(user, funnel)) || !canUserMutateFunnels(user))) {
      res.status(403).json({ error: 'Sem permissão para configurar execução neste funil.' });
      return;
    }
    const config = saveNodeExecutionConfig(
      String(req.params.funnelId),
      String(req.params.nodeId),
      req.body ?? {},
    );
    res.json({ config });
  });

  app.post('/api/v1/execution/dry-run', requireScope('funnels:read'), async (req, res) => {
    try {
      const funnelId = String(req.body?.funnelId ?? '');
      const nodeId = String(req.body?.nodeId ?? '');
      const funnel = await getFunnel(funnelId);
      if (!funnel) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      const user = resolveUserFromRequest(req);
      if (user && !userCanAccessFunnel(user, funnel)) {
        res.status(403).json({ error: 'Sem permissão neste funil.' });
        return;
      }
      const report = await runSandboxDryRun(funnel, nodeId, req.body?.overrideConfig);
      res.json({ report });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro no Sandbox.' });
    }
  });

  app.post('/api/v1/execution/run', requireScope('funnels:write'), async (req, res) => {
    try {
      const funnelId = String(req.body?.funnelId ?? '');
      const nodeId = String(req.body?.nodeId ?? '');
      const funnel = await getFunnel(funnelId);
      if (!funnel) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      const user = resolveUserFromRequest(req);
      if (user && (!userCanAccessFunnel(user, funnel) || !canUserMutateFunnels(user))) {
        res.status(403).json({ error: 'Sem permissão para executar neste funil.' });
        return;
      }
      const actor = user?.name || user?.email || 'Operador Workspace';
      const idempotencyKey =
        typeof req.body?.idempotencyKey === 'string' && req.body.idempotencyKey.trim()
          ? req.body.idempotencyKey.trim().slice(0, 120)
          : undefined;
      const result = await executeNodeAction({
        funnel,
        nodeId,
        actor,
        idempotencyKey,
        overrideConfig: req.body?.overrideConfig,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao executar etapa.' });
    }
  });

  app.post('/api/v1/execution/runs/:runId/decision', requireScope('funnels:write'), async (req, res) => {
    try {
      const user = resolveUserFromRequest(req);
      if (user && !canUserMutateFunnels(user)) {
        res.status(403).json({ error: 'Sem permissão para aprovar/recusar execuções.' });
        return;
      }
      const decision = req.body?.decision === 'approve' ? 'approve' : 'reject';
      const actor = user?.name || user?.email || 'Operador Workspace';
      const run = await decideExecutionRun({
        runId: String(req.params.runId),
        decision,
        actor,
        resolveFunnel: getFunnel,
      });
      if (!run) {
        res.status(404).json({ error: 'Execução não encontrada.' });
        return;
      }
      res.json({ run });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao processar decisão.' });
    }
  });

  app.post('/api/v1/execution/script-test', requireScope('funnels:read'), async (req, res) => {
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const out = runSandboxedScript(code, {
      node: {
        id: String(req.body?.node?.id ?? 'preview'),
        label: String(req.body?.node?.label ?? 'Etapa teste'),
        type: String(req.body?.node?.type ?? 'landing'),
        visitors: Number(req.body?.node?.visitors ?? 0),
        conversionRate: Number(req.body?.node?.conversionRate ?? 0),
        revenue: Number(req.body?.node?.revenue ?? 0),
      },
      leads: Array.isArray(req.body?.leads) ? req.body.leads.slice(0, 200) : [],
    });
    res.json(out);
  });

  app.get('/api/v1/execution/intelligence/:funnelId', requireScope('funnels:read'), async (req, res) => {
    const funnel = await getFunnel(String(req.params.funnelId));
    if (!funnel) {
      res.status(404).json({ error: 'Funil não encontrado.' });
      return;
    }
    const user = resolveUserFromRequest(req);
    if (user && !userCanAccessFunnel(user, funnel)) {
      res.status(403).json({ error: 'Sem permissão neste funil.' });
      return;
    }
    const spendMultiplier = Number(req.query.spendMultiplier ?? 1);
    const conversionLiftPct = Number(req.query.conversionLiftPct ?? 0);
    const leaks = detectRevenueLeaks(funnel);
    const profit = computeNetProfitSummary(funnel);
    const whatIf7d = projectWhatIfScenario(funnel, { days: 7, spendMultiplier, conversionLiftPct });
    const whatIf30d = projectWhatIfScenario(funnel, { days: 30, spendMultiplier, conversionLiftPct });
    const abDecisions = (funnel.variations ?? [])
      .filter((v) => v.abStats)
      .map((v) =>
        evaluateAbTestWinner({
          variationId: v.id,
          name: v.name,
          visitorsA: v.abStats!.visitorsA,
          conversionsA: v.abStats!.conversionsA,
          visitorsB: v.abStats!.visitorsB,
          conversionsB: v.abStats!.conversionsB,
        }),
      );
    res.json({ leaks, profit, whatIf7d, whatIf30d, abDecisions });
  });

  app.post('/api/v1/execution/uptime/:funnelId', requireScope('funnels:read'), async (req, res) => {
    const funnel = await getFunnel(String(req.params.funnelId));
    if (!funnel) {
      res.status(404).json({ error: 'Funil não encontrado.' });
      return;
    }
    const user = resolveUserFromRequest(req);
    if (user && !userCanAccessFunnel(user, funnel)) {
      res.status(403).json({ error: 'Sem permissão neste funil.' });
      return;
    }
    const checks = await checkUptimeForFunnelPages(funnel);
    res.json({ checks });
  });

  app.post('/api/v1/execution/memory', requireScope('funnels:write'), async (req, res) => {
    const funnelId = String(req.body?.funnelId ?? '');
    const label = String(req.body?.label ?? '').trim();
    if (!funnelId || !label) {
      res.status(400).json({ error: 'Informe o funil e o aprendizado.' });
      return;
    }
    const funnel = await getFunnel(funnelId);
    const user = resolveUserFromRequest(req);
    if (user && ((funnel && !userCanAccessFunnel(user, funnel)) || !canUserMutateFunnels(user))) {
      res.status(403).json({ error: 'Sem permissão para registrar memória neste funil.' });
      return;
    }
    const entry = addAgentMemoryEntry({
      funnelId,
      brandId: typeof req.body?.brandId === 'string' ? req.body.brandId : undefined,
      nodeId: typeof req.body?.nodeId === 'string' ? req.body.nodeId : undefined,
      kind: ['win', 'loss', 'insight'].includes(req.body?.kind) ? req.body.kind : 'insight',
      label,
      note: typeof req.body?.note === 'string' ? req.body.note : '',
      conversionDeltaPct:
        req.body?.conversionDeltaPct !== undefined ? Number(req.body.conversionDeltaPct) : undefined,
      revenueDeltaBRL:
        req.body?.revenueDeltaBRL !== undefined ? Number(req.body.revenueDeltaBRL) : undefined,
      hourBucket: typeof req.body?.hourBucket === 'string' ? req.body.hourBucket : undefined,
    });
    res.status(201).json({ entry });
  });

  app.post('/api/v1/execution/playbooks/apply', requireScope('funnels:write'), async (req, res) => {
    const funnelId = String(req.body?.funnelId ?? '');
    const nodeId = String(req.body?.nodeId ?? '');
    const playbookId = String(req.body?.playbookId ?? '');
    const funnel = await getFunnel(funnelId);
    if (!funnel) {
      res.status(404).json({ error: 'Funil não encontrado.' });
      return;
    }
    const user = resolveUserFromRequest(req);
    if (user && (!userCanAccessFunnel(user, funnel) || !canUserMutateFunnels(user))) {
      res.status(403).json({ error: 'Sem permissão para aplicar playbook neste funil.' });
      return;
    }
    const pb = EXECUTABLE_PLAYBOOKS.find((p) => p.id === playbookId);
    if (!pb) {
      res.status(404).json({ error: 'Playbook não encontrado.' });
      return;
    }
    const config = saveNodeExecutionConfig(funnelId, nodeId, {
      mode: pb.recommendedMode,
      actionKind: pb.actionKind,
      messageTemplate: pb.messageTemplate,
      scriptCode: pb.scriptCode,
      guardrails: pb.guardrails,
    });
    res.json({ config, playbook: pb });
  });

  app.get('/api/v1/execution/executive-report/:funnelId', requireScope('funnels:read'), async (req, res) => {
    const funnel = await getFunnel(String(req.params.funnelId));
    if (!funnel) {
      res.status(404).json({ error: 'Funil não encontrado.' });
      return;
    }
    const user = resolveUserFromRequest(req);
    if (user && !userCanAccessFunnel(user, funnel)) {
      res.status(403).json({ error: 'Sem permissão neste funil.' });
      return;
    }
    const markdown = buildExecutiveReportMarkdown(funnel);
    res.json({ markdown, funnelName: funnel.name, generatedAt: new Date().toISOString() });
  });
}
