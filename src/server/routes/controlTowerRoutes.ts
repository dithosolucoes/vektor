import type { Express, RequestHandler } from 'express';
import { listAuditLogs as listEnterpriseAuditLogs } from '../enterpriseLedger.ts';
import {
  addSuppressionEntry,
  createOutboundWebhookRule,
  deleteOutboundWebhookRule,
  dispatchOutboundAlert,
  getControlTowerSummary,
  removeSuppressionEntry,
  retryWebhookLogEntry,
  updateOutboundWebhookRule,
} from '../store.ts';
import type { AlertEventType, LegalBasisType } from '../../shared/types.ts';

export function registerControlTowerRoutes(
  app: Express,
  requireScope: (requiredScope?: string) => RequestHandler,
): void {
  app.get('/api/v1/control-tower/summary', requireScope('funnels:read'), async (_req, res) => {
    try {
      const summary = await getControlTowerSummary();
      const ledgerLogs = listEnterpriseAuditLogs(150).map((l) => ({
        id: l.id,
        actor: l.actorRole ? `${l.actorName} (${l.actorRole})` : l.actorName,
        action: l.action,
        entityType: l.entityType,
        summary: l.summary,
        createdAt: l.createdAt,
      }));
      const mergedAudit = [...summary.auditLogs, ...ledgerLogs].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      res.json({ ...summary, auditLogs: mergedAudit.slice(0, 200) });
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao carregar Torre de Controle.' });
    }
  });

  app.post('/api/v1/control-tower/suppressions', requireScope('funnels:write'), async (req, res) => {
    try {
      const entry = await addSuppressionEntry({
        brandId: typeof req.body?.brandId === 'string' && req.body.brandId.trim() ? req.body.brandId.trim() : undefined,
        email: typeof req.body?.email === 'string' ? req.body.email : undefined,
        phone: typeof req.body?.phone === 'string' ? req.body.phone : undefined,
        reason: typeof req.body?.reason === 'string' ? req.body.reason : undefined,
        legalBasis: (typeof req.body?.legalBasis === 'string' ? req.body.legalBasis : 'consentimento') as LegalBasisType,
      });
      res.status(201).json({ entry });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao adicionar bloqueio LGPD.' });
    }
  });

  app.delete('/api/v1/control-tower/suppressions/:id', requireScope('funnels:write'), async (req, res) => {
    const deleted = await removeSuppressionEntry(String(req.params.id));
    if (!deleted) {
      res.status(404).json({ error: 'Registro não encontrado.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.post('/api/v1/control-tower/outbound-webhooks', requireScope('funnels:write'), async (req, res) => {
    try {
      const rule = await createOutboundWebhookRule({
        name: String(req.body?.name ?? 'Alerta VektorFunnel'),
        url: String(req.body?.url ?? ''),
        brandId: typeof req.body?.brandId === 'string' && req.body.brandId.trim() ? req.body.brandId.trim() : undefined,
        events: Array.isArray(req.body?.events) ? (req.body.events as AlertEventType[]) : ['roas_below_breakeven'],
        active: req.body?.active !== false,
        secretHeader: typeof req.body?.secretHeader === 'string' ? req.body.secretHeader : undefined,
      });
      res.status(201).json({ rule });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao criar webhook de alerta.' });
    }
  });

  app.patch('/api/v1/control-tower/outbound-webhooks/:id', requireScope('funnels:write'), async (req, res) => {
    try {
      const rule = await updateOutboundWebhookRule(String(req.params.id), req.body ?? {});
      if (!rule) {
        res.status(404).json({ error: 'Regra de alerta não encontrada.' });
        return;
      }
      res.json({ rule });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao atualizar regra.' });
    }
  });

  app.delete('/api/v1/control-tower/outbound-webhooks/:id', requireScope('funnels:write'), async (req, res) => {
    const deleted = await deleteOutboundWebhookRule(String(req.params.id));
    if (!deleted) {
      res.status(404).json({ error: 'Regra de alerta não encontrada.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.post('/api/v1/control-tower/outbound-webhooks/:id/test', requireScope('funnels:write'), async (req, res) => {
    try {
      const result = await dispatchOutboundAlert('funnel_published', {
        onlyRuleId: String(req.params.id),
        summary: 'Teste de conectividade da Torre de Controle VektorFunnel.',
      });
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao testar webhook.' });
    }
  });

  app.post('/api/v1/control-tower/webhook-logs/:id/retry', requireScope('funnels:write'), async (req, res) => {
    try {
      const log = await retryWebhookLogEntry(String(req.params.id));
      if (!log) {
        res.status(404).json({ error: 'Log não encontrado.' });
        return;
      }
      res.json({ log });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao reprocessar log.' });
    }
  });

}
