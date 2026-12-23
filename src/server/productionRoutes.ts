import type { Express, RequestHandler } from 'express';
import { z } from 'zod';
import {
  claimInitialOwnerAccount,
  clearMediaSessionCookie,
  createTeamAccount,
  deleteTeamAccount,
  getAuthStatus,
  isAuthEnforced,
  loginWithCredentials,
  requireRole,
  resolveUserFromRequest,
  setMediaSessionCookie,
  setRequireLoginFlag,
  updateTeamAccount,
  type WorkspaceRole,
} from './auth.ts';
import { getAiUsageStatus } from './aiUsage.ts';
import { createAutoBackup, listAutoBackups, restoreAutoBackup } from './autoBackup.ts';
import { appendAuditLog } from './enterpriseLedger.ts';
import {
  fetchGitHubLatestCommit,
  fetchVercelLatestDeployment,
  getDeployConnectorsHealth,
  listNodeDeployBindings,
  removeNodeDeployBinding,
  upsertNodeDeployBinding,
} from './deployConnectors.ts';
import { logger } from './logger.ts';
import {
  approveMaestroJob,
  cancelMaestroJob,
  enqueuePixRecoveryRecipe,
  evaluateFunnelAutomationNodes,
  getMaestroState,
  rejectMaestroJob,
  runMaestroTick,
  scheduleMaestroJob,
  setMaestroEnabled,
} from './maestroEngine.ts';
import { getObjectStorageStatus } from './objectStorage.ts';
import { getAlertWebhookStatus } from './alertDispatcher.ts';
import { runPageQaCheck } from './pageQa.ts';
import { getStorageMode } from './store.ts';

type RequireScopeFn = (scope: 'funnels:read' | 'funnels:write' | 'metrics:write') => RequestHandler;

export function registerProductionRoutes(app: Express, requireScope: RequireScopeFn): void {
  // ========================================================================
  // 1. Auth & RBAC (owner / manager / sales / viewer)
  // ========================================================================
  app.get('/api/v1/auth/status', (req, res) => {
    const user = resolveUserFromRequest(req);
    res.json(getAuthStatus(user));
  });

  app.post('/api/v1/auth/claim-owner', (req, res) => {
    try {
      const parsed = z
        .object({
          name: z.string().min(1).max(120),
          email: z.string().email().max(180),
          password: z.string().min(6).max(200),
        })
        .parse(req.body);
      const out = claimInitialOwnerAccount(parsed);
      appendAuditLog({
        actorId: out.user.id,
        actorName: out.user.name,
        actorRole: out.user.role,
        action: 'owner_claimed',
        entityType: 'auth_account',
        entityId: out.user.id,
        summary: `Conta principal (Dono) configurada: ${out.user.email}`,
      });
      setMediaSessionCookie(res, out.token);
      res.status(201).json(out);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao configurar conta.' });
    }
  });

  app.post('/api/v1/auth/login', (req, res) => {
    try {
      const parsed = z
        .object({
          email: z.string().max(180).default(''),
          password: z.string().min(1).max(200),
        })
        .parse(req.body);
      const out = loginWithCredentials(parsed);
      if (!out) {
        res.status(401).json({ error: 'E-mail ou senha inválidos.' });
        return;
      }
      setMediaSessionCookie(res, out.token);
      res.json(out);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao autenticar.' });
    }
  });

  app.post('/api/v1/auth/logout', (_req, res) => {
    clearMediaSessionCookie(res);
    res.json({ ok: true });
  });

  app.post('/api/v1/auth/require-login', requireRole('owner'), (req, res) => {
    try {
      const enabled = Boolean(req.body?.requireLogin);
      const value = setRequireLoginFlag(enabled);
      const actor = resolveUserFromRequest(req);
      appendAuditLog({
        actorId: actor?.id,
        actorName: actor?.name || 'Administrador',
        actorRole: actor?.role || 'owner',
        action: 'require_login_toggled',
        entityType: 'auth_settings',
        summary: `Exigência de login alterada para: ${value ? 'ATIVADA' : 'DESATIVADA'}`,
      });
      res.json({ requireLogin: value });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao atualizar proteção.' });
    }
  });

  app.post('/api/v1/auth/accounts', requireRole('owner'), (req, res) => {
    try {
      const parsed = z
        .object({
          name: z.string().min(1).max(120),
          email: z.string().email().max(180),
          password: z.string().min(6).max(200),
          role: z.enum(['owner', 'manager', 'sales', 'viewer']),
          accessMode: z.enum(['all', 'restricted']).optional(),
          companyIds: z.array(z.string().max(120)).optional(),
          brandIds: z.array(z.string().max(120)).optional(),
          funnelIds: z.array(z.string().max(120)).optional(),
        })
        .parse(req.body);
      const user = createTeamAccount(parsed);
      const actor = resolveUserFromRequest(req);
      appendAuditLog({
        actorId: actor?.id,
        actorName: actor?.name || 'Dono',
        actorRole: actor?.role || 'owner',
        action: 'team_account_created',
        entityType: 'auth_account',
        entityId: user.id,
        summary: `Usuário criado: ${user.name} (${user.email}) · ${user.role} · ${user.accessMode === 'restricted' ? 'restrito' : 'acesso total'}`,
      });
      res.status(201).json({ user });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao criar usuário.' });
    }
  });

  app.patch('/api/v1/auth/accounts/:id', requireRole('owner'), (req, res) => {
    try {
      const parsed = z
        .object({
          name: z.string().min(1).max(120).optional(),
          email: z.string().email().max(180).optional(),
          password: z.string().max(200).optional(),
          role: z.enum(['owner', 'manager', 'sales', 'viewer']).optional(),
          active: z.boolean().optional(),
          accessMode: z.enum(['all', 'restricted']).optional(),
          companyIds: z.array(z.string().max(120)).optional(),
          brandIds: z.array(z.string().max(120)).optional(),
          funnelIds: z.array(z.string().max(120)).optional(),
        })
        .parse(req.body);
      const user = updateTeamAccount(String(req.params.id), {
        ...parsed,
        role: parsed.role as WorkspaceRole | undefined,
      });
      if (!user) {
        res.status(404).json({ error: 'Usuário não encontrado.' });
        return;
      }
      const actor = resolveUserFromRequest(req);
      appendAuditLog({
        actorId: actor?.id,
        actorName: actor?.name || 'Dono',
        actorRole: actor?.role || 'owner',
        action: 'team_account_updated',
        entityType: 'auth_account',
        entityId: user.id,
        summary: `Acessos atualizados: ${user.name} (${user.role} · ${user.active ? 'ativo' : 'inativo'} · ${user.accessMode === 'restricted' ? 'restrito' : 'total'})`,
      });
      res.json({ user });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao atualizar usuário.' });
    }
  });

  app.delete('/api/v1/auth/accounts/:id', requireRole('owner'), (req, res) => {
    try {
      const actor = resolveUserFromRequest(req);
      const ok = deleteTeamAccount(String(req.params.id), actor?.id);
      if (!ok) {
        res.status(404).json({ error: 'Usuário não encontrado.' });
        return;
      }
      appendAuditLog({
        actorId: actor?.id,
        actorName: actor?.name || 'Dono',
        actorRole: actor?.role || 'owner',
        action: 'team_account_deleted',
        entityType: 'auth_account',
        entityId: String(req.params.id),
        summary: `Usuário removido (${String(req.params.id)}).`,
      });
      res.json({ deleted: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao remover usuário.' });
    }
  });

  // ========================================================================
  // 2. Unified Production Health, AI Budget, Cloud Storage & Logs
  // ========================================================================
  app.get('/api/v1/production/health', requireScope('funnels:read'), (_req, res) => {
    const mode = getStorageMode();
    res.json({
      databaseMode: mode,
      databaseLabel:
        mode === 'postgresql-prisma'
          ? 'PostgreSQL (Prisma) conectado'
          : 'Armazenamento local do servidor (aguardando DATABASE_URL)',
      storageSummary:
        mode === 'postgresql-prisma'
          ? 'Persistência unificada em PostgreSQL via Prisma.'
          : 'Modo preview local em arquivo JSON (defina DATABASE_URL para PostgreSQL em produção).',
      authEnforced: isAuthEnforced(),
      storage: getObjectStorageStatus(),
      ai: getAiUsageStatus(),
      deploys: getDeployConnectorsHealth(),
      maestro: getMaestroState().stats,
      backups: {
        intervalMinutes: listAutoBackups().intervalMinutes,
        count: listAutoBackups().backups.length,
        lastBackupAt: listAutoBackups().lastBackupAt,
      },
      logsStats: logger.getStats(),
      recentLogs: logger.getRecent(40),
      stripeWebhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim()),
      alertWebhook: getAlertWebhookStatus(),
    });
  });

  // ========================================================================
  // 3. GitHub + Vercel Deploy Bindings & SSRF-Safe Live Page QA
  // ========================================================================
  app.get('/api/v1/deploys', requireScope('funnels:read'), (req, res) => {
    const funnelId = typeof req.query.funnelId === 'string' ? req.query.funnelId : undefined;
    res.json({
      health: getDeployConnectorsHealth(),
      bindings: listNodeDeployBindings(funnelId),
    });
  });

  app.post('/api/v1/deploys', requireScope('funnels:write'), (req, res) => {
    try {
      const parsed = z
        .object({
          funnelId: z.string().min(1).max(120),
          nodeId: z.string().min(1).max(120),
          repo: z.string().max(180).optional(),
          branch: z.string().max(120).optional(),
          liveUrl: z.string().max(500).optional(),
          previewUrl: z.string().max(500).optional(),
          vercelProjectId: z.string().max(160).optional(),
        })
        .parse(req.body);
      const binding = upsertNodeDeployBinding(parsed);
      res.status(201).json({ binding });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Vínculo inválido.' });
    }
  });

  app.delete('/api/v1/deploys/:funnelId/:nodeId', requireScope('funnels:write'), (req, res) => {
    const removed = removeNodeDeployBinding(String(req.params.funnelId), String(req.params.nodeId));
    res.json({ removed });
  });

  app.post('/api/v1/deploys/sync-status', requireScope('funnels:write'), async (req, res) => {
    try {
      const parsed = z
        .object({
          funnelId: z.string().min(1),
          nodeId: z.string().min(1),
        })
        .parse(req.body);
      const binding = listNodeDeployBindings(parsed.funnelId).find((b) => b.nodeId === parsed.nodeId);
      if (!binding) {
        res.status(404).json({ error: 'Vínculo de deploy não encontrado.' });
        return;
      }
      const [gh, vc] = await Promise.all([
        binding.repo ? fetchGitHubLatestCommit(binding.repo, binding.branch || 'main') : Promise.resolve(null),
        binding.vercelProjectId ? fetchVercelLatestDeployment(binding.vercelProjectId) : Promise.resolve(null),
      ]);
      const updated = upsertNodeDeployBinding({
        ...binding,
        ...(gh?.sha ? { lastCommitSha: gh.sha } : {}),
        ...(vc?.status ? { lastDeployStatus: vc.status } : {}),
        ...(vc?.createdAt ? { lastDeployAt: vc.createdAt } : {}),
        ...(vc?.url ? { previewUrl: vc.url } : {}),
      });
      res.json({ binding: updated, github: gh, vercel: vc });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao consultar deploy.' });
    }
  });

  app.post('/api/v1/qa/check-page', requireScope('funnels:write'), async (req, res) => {
    try {
      const parsed = z
        .object({
          url: z.string().min(1).max(600),
          funnelId: z.string().max(120).optional(),
          nodeId: z.string().max(120).optional(),
        })
        .parse(req.body);
      const report = await runPageQaCheck(parsed.url);
      if (parsed.funnelId && parsed.nodeId) {
        upsertNodeDeployBinding({
          funnelId: parsed.funnelId,
          nodeId: parsed.nodeId,
          liveUrl: report.url,
          lastQaStatus: report.status,
          lastQaAt: report.checkedAt,
          lastQaSummary:
            report.issues.length > 0
              ? report.issues.join(' · ')
              : `OK (${report.httpStatus} · ${report.latencyMs}ms · ${report.pixelsDetected.length} pixel(s))`,
          ...(report.screenshotUrl ? { screenshotUrl: report.screenshotUrl } : {}),
        });
      }
      res.json({ report });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao testar página.' });
    }
  });

  // ========================================================================
  // 4. Maestro Active Execution Engine
  // ========================================================================
  app.get('/api/v1/maestro', requireScope('funnels:read'), (_req, res) => {
    res.json(getMaestroState());
  });

  app.post('/api/v1/maestro/toggle', requireScope('funnels:write'), (req, res) => {
    const enabled = setMaestroEnabled(Boolean(req.body?.enabled));
    const actor = resolveUserFromRequest(req);
    appendAuditLog({
      actorId: actor?.id,
      actorName: actor?.name || 'Operador',
      actorRole: actor?.role || 'local',
      action: 'maestro_toggled',
      entityType: 'maestro',
      summary: `Maestro Ativo alterado para: ${enabled ? 'LIGADO' : 'PAUSADO'}`,
    });
    res.json({ enabled });
  });

  app.post('/api/v1/maestro/jobs', requireScope('funnels:write'), (req, res) => {
    try {
      const parsed = z
        .object({
          funnelId: z.string().min(1).max(120),
          leadId: z.string().max(120).optional(),
          nodeId: z.string().max(120).optional(),
          label: z.string().min(1).max(180),
          actionType: z.enum(['whatsapp_message', 'webhook_post', 'advance_lead', 'sla_alert']),
          delayMinutes: z.number().min(0).max(43200).optional(),
          condition: z.enum(['always', 'not_paid', 'no_reply', 'sla_overdue']).optional(),
          payload: z
            .object({
              message: z.string().max(2000).optional(),
              templateName: z.string().max(120).optional(),
              webhookUrl: z.string().max(500).optional(),
              targetNodeId: z.string().max(120).optional(),
              phone: z.string().max(40).optional(),
              leadName: z.string().max(120).optional(),
            })
            .optional(),
        })
        .parse(req.body);
      const job = scheduleMaestroJob(parsed);
      res.status(201).json({ job });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao agendar ação.' });
    }
  });

  app.post('/api/v1/maestro/recipes/pix-recovery', requireScope('funnels:write'), (req, res) => {
    try {
      const parsed = z
        .object({
          funnelId: z.string().min(1).max(120),
          leadId: z.string().max(120).optional(),
          leadName: z.string().max(120).optional(),
          phone: z.string().max(40).optional(),
          webhookUrl: z.string().max(500).optional(),
        })
        .parse(req.body);
      const jobs = enqueuePixRecoveryRecipe(parsed);
      res.status(201).json({ jobs });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao criar cadência Pix.' });
    }
  });

  app.post('/api/v1/maestro/run', requireScope('funnels:write'), async (req, res) => {
    const forceJobId = typeof req.body?.jobId === 'string' ? req.body.jobId : undefined;
    const summary = await runMaestroTick({ forceJobId });
    res.json({ summary, state: getMaestroState() });
  });

  app.delete('/api/v1/maestro/jobs/:id', requireScope('funnels:write'), (req, res) => {
    const canceled = cancelMaestroJob(String(req.params.id));
    res.json({ canceled });
  });

  app.post('/api/v1/maestro/approvals/:id/approve', requireScope('funnels:write'), async (req, res) => {
    const actor = resolveUserFromRequest(req);
    const approverName = actor?.name || 'Operador';
    const job = approveMaestroJob(String(req.params.id), approverName);
    if (!job) {
      res.status(404).json({ error: 'Aprovação pendente não encontrada.' });
      return;
    }
    appendAuditLog({
      actorId: actor?.id,
      actorName: approverName,
      actorRole: actor?.role || 'local',
      action: 'maestro_approval_approved',
      entityType: 'maestro_job',
      entityId: job.id,
      summary: `Aprovação humana concedida para: ${job.label}`,
    });
    const runNow = req.body?.runNow !== false;
    const summary = runNow ? await runMaestroTick({ forceJobId: job.id }) : null;
    res.json({ job, summary, state: getMaestroState() });
  });

  app.post('/api/v1/maestro/approvals/:id/reject', requireScope('funnels:write'), (req, res) => {
    const actor = resolveUserFromRequest(req);
    const approverName = actor?.name || 'Operador';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 300) : undefined;
    const job = rejectMaestroJob(String(req.params.id), approverName, reason);
    if (!job) {
      res.status(404).json({ error: 'Aprovação pendente não encontrada.' });
      return;
    }
    appendAuditLog({
      actorId: actor?.id,
      actorName: approverName,
      actorRole: actor?.role || 'local',
      action: 'maestro_approval_rejected',
      entityType: 'maestro_job',
      entityId: job.id,
      summary: `Aprovação humana recusada para: ${job.label}${reason ? ` (${reason})` : ''}`,
    });
    res.json({ job, state: getMaestroState() });
  });

  app.post('/api/v1/maestro/evaluate-funnel', requireScope('funnels:write'), async (req, res) => {
    try {
      const parsed = z
        .object({
          funnelId: z.string().min(1).max(120),
          triggerNodeId: z.string().max(120).optional(),
          dryRun: z.boolean().optional(),
          leadId: z.string().max(120).optional(),
          leadName: z.string().max(120).optional(),
          phone: z.string().max(40).optional(),
        })
        .parse(req.body);
      const result = await evaluateFunnelAutomationNodes(parsed.funnelId, parsed);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao avaliar automações.' });
    }
  });

  // ========================================================================
  // 5. Scheduled Auto-Backups
  // ========================================================================
  app.get('/api/v1/backups', requireScope('funnels:read'), (_req, res) => {
    res.json(listAutoBackups());
  });

  app.post('/api/v1/backups', requireScope('funnels:write'), async (_req, res) => {
    try {
      const backup = await createAutoBackup('manual');
      res.status(201).json({ backup, ...listAutoBackups() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao gerar backup.' });
    }
  });

  app.post('/api/v1/backups/:id/restore', requireRole('owner'), async (req, res) => {
    try {
      const ok = await restoreAutoBackup(String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Backup não encontrado.' });
        return;
      }
      const actor = resolveUserFromRequest(req);
      appendAuditLog({
        actorId: actor?.id,
        actorName: actor?.name || 'Administrador',
        actorRole: actor?.role || 'owner',
        action: 'backup_restored',
        entityType: 'backup',
        entityId: String(req.params.id),
        summary: `Backup restaurado: ${req.params.id}`,
      });
      res.json({ restored: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao restaurar backup.' });
    }
  });
}
