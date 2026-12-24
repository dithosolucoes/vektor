import type { Express, RequestHandler } from 'express';
import { askBusinessBrain, generateExecutiveDigest } from '../brainAi.ts';
import {
  addBrainAttachment,
  addBrainComment,
  cloneBrainItem,
  createBrainItem,
  createBrainLink,
  createBrainRule,
  createBrainTask,
  createBrainTemplate,
  createBrainUser,
  decideBrainItemApproval,
  deleteBrainGoal,
  deleteBrainItem,
  deleteBrainLink,
  deleteBrainTask,
  deleteBrainTemplate,
  enqueueRetryJob,
  exportBrainBundle,
  getBacklinksForEntity,
  getBrainState,
  importBrainBundle,
  processRetryQueue,
  promoteBrainIdea,
  removeBrainAttachment,
  resolveBrainAttachmentFile,
  restoreBrainItemVersion,
  runPlaybookIntoTasks,
  runRetentionSweep,
  searchUniverse,
  toggleBrainRule,
  triggerBrainRuleManually,
  updateBrainItem,
  updateBrainTask,
  updateBrainUser,
  updateConnectorStatus,
  updateRetentionPolicy,
  upsertBrainGoal,
  verifyBrainUserLogin,
} from '../brainStore.ts';
import type { BrainEntityType } from '../../shared/brainTypes.ts';

export function registerBrainRoutes(
  app: Express,
  requireScope: (requiredScope?: string) => RequestHandler,
): void {
  app.get('/api/v1/brain', requireScope('funnels:read'), (_req, res) => {
    res.json(getBrainState());
  });

  app.get('/api/v1/brain/search', requireScope('funnels:read'), async (req, res) => {
    try {
      const q = String(req.query.q ?? '');
      const results = await searchUniverse(q);
      res.json({ results });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro na busca universal.' });
    }
  });

  app.get('/api/v1/brain/export', requireScope('funnels:read'), (_req, res) => {
    res.json(exportBrainBundle());
  });

  app.post('/api/v1/brain/import', requireScope('funnels:write'), (req, res) => {
    try {
      const summary = importBrainBundle(req.body);
      res.json({ imported: true, ...summary, state: getBrainState() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao importar backup.' });
    }
  });

  app.post('/api/v1/brain/items', requireScope('funnels:write'), (req, res) => {
    try {
      const item = createBrainItem(req.body ?? {});
      res.status(201).json({ item });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao criar item.' });
    }
  });

  app.patch('/api/v1/brain/items/:id', requireScope('funnels:write'), (req, res) => {
    try {
      const item = updateBrainItem(String(req.params.id), req.body ?? {});
      if (!item) {
        res.status(404).json({ error: 'Item não encontrado.' });
        return;
      }
      res.json({ item });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao atualizar item.' });
    }
  });

  app.delete('/api/v1/brain/items/:id', requireScope('funnels:write'), (req, res) => {
    const ok = deleteBrainItem(String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Item não encontrado.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.post('/api/v1/brain/items/:id/restore-version', requireScope('funnels:write'), (req, res) => {
    const versionId = String(req.body?.versionId ?? '');
    const actor = typeof req.body?.actor === 'string' ? req.body.actor : 'Operador Principal';
    const item = restoreBrainItemVersion(String(req.params.id), versionId, actor);
    if (!item) {
      res.status(404).json({ error: 'Item ou versão não encontrada.' });
      return;
    }
    res.json({ item });
  });

  app.post('/api/v1/brain/items/:id/clone', requireScope('funnels:write'), (req, res) => {
    const clone = cloneBrainItem(String(req.params.id), req.body ?? {});
    if (!clone) {
      res.status(404).json({ error: 'Item não encontrado.' });
      return;
    }
    res.status(201).json({ item: clone });
  });

  app.post('/api/v1/brain/items/:id/approval', requireScope('funnels:write'), (req, res) => {
    const decision =
      req.body?.decision === 'approve'
        ? 'approve'
        : req.body?.decision === 'reject'
          ? 'reject'
          : 'request';
    const actor = typeof req.body?.actor === 'string' && req.body.actor.trim() ? req.body.actor.trim() : 'Operador Principal';
    const note = typeof req.body?.note === 'string' ? req.body.note : undefined;
    const item = decideBrainItemApproval(String(req.params.id), decision, actor, note);
    if (!item) {
      res.status(404).json({ error: 'Item não encontrado.' });
      return;
    }
    res.json({ item });
  });

  app.post('/api/v1/brain/items/:id/promote', requireScope('funnels:write'), (req, res) => {
    const target =
      req.body?.target === 'task'
        ? 'task'
        : req.body?.target === 'decision'
          ? 'decision'
          : 'asset';
    const actor = typeof req.body?.actor === 'string' ? req.body.actor : 'Operador Principal';
    const result = promoteBrainIdea(String(req.params.id), target, actor);
    if (!result) {
      res.status(404).json({ error: 'Ideia não encontrada.' });
      return;
    }
    res.json(result);
  });

  app.post('/api/v1/brain/items/:id/run-playbook', requireScope('funnels:write'), (req, res) => {
    try {
      const tasks = runPlaybookIntoTasks(String(req.params.id), req.body ?? {});
      res.status(201).json({ tasks });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao executar playbook.' });
    }
  });

  app.post('/api/v1/brain/items/:id/attachments', requireScope('funnels:write'), (req, res) => {
    try {
      const fileName = String(req.body?.fileName ?? '');
      const mimeType = String(req.body?.mimeType ?? 'application/octet-stream');
      const contentBase64 = String(req.body?.contentBase64 ?? '');
      const uploadedBy = typeof req.body?.uploadedBy === 'string' ? req.body.uploadedBy : 'Operador Principal';
      const attachment = addBrainAttachment(String(req.params.id), {
        fileName,
        mimeType,
        contentBase64,
        uploadedBy,
      });
      res.status(201).json({ attachment });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao anexar arquivo.' });
    }
  });

  app.get('/api/v1/brain/items/:id/attachments/:attId/download', requireScope('funnels:read'), (req, res) => {
    const resolved = resolveBrainAttachmentFile(String(req.params.id), String(req.params.attId));
    if (!resolved) {
      res.status(404).json({ error: 'Arquivo não encontrado.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename="${resolved.fileName.replace(/"/g, '')}"`);
    res.setHeader('Content-Type', resolved.mimeType || 'application/octet-stream');
    res.sendFile(resolved.filePath);
  });

  app.delete('/api/v1/brain/items/:id/attachments/:attId', requireScope('funnels:write'), (req, res) => {
    const ok = removeBrainAttachment(String(req.params.id), String(req.params.attId));
    if (!ok) {
      res.status(404).json({ error: 'Arquivo não encontrado.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.get('/api/v1/brain/backlinks/:entityType/:entityId', requireScope('funnels:read'), (req, res) => {
    const data = getBacklinksForEntity(
      String(req.params.entityType) as BrainEntityType,
      String(req.params.entityId),
    );
    res.json(data);
  });

  app.post('/api/v1/brain/links', requireScope('funnels:write'), (req, res) => {
    try {
      const link = createBrainLink(req.body ?? {});
      res.status(201).json({ link });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao criar vínculo.' });
    }
  });

  app.delete('/api/v1/brain/links/:id', requireScope('funnels:write'), (req, res) => {
    const ok = deleteBrainLink(String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Vínculo não encontrado.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.post('/api/v1/brain/templates', requireScope('funnels:write'), (req, res) => {
    try {
      const template = createBrainTemplate(req.body ?? {});
      res.status(201).json({ template });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao criar template.' });
    }
  });

  app.delete('/api/v1/brain/templates/:id', requireScope('funnels:write'), (req, res) => {
    const ok = deleteBrainTemplate(String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Template não encontrado.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.post('/api/v1/brain/tasks', requireScope('funnels:write'), (req, res) => {
    try {
      const task = createBrainTask(req.body ?? {});
      res.status(201).json({ task });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao criar tarefa.' });
    }
  });

  app.patch('/api/v1/brain/tasks/:id', requireScope('funnels:write'), (req, res) => {
    const task = updateBrainTask(String(req.params.id), req.body ?? {});
    if (!task) {
      res.status(404).json({ error: 'Tarefa não encontrada.' });
      return;
    }
    res.json({ task });
  });

  app.delete('/api/v1/brain/tasks/:id', requireScope('funnels:write'), (req, res) => {
    const ok = deleteBrainTask(String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Tarefa não encontrada.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.post('/api/v1/brain/comments', requireScope('funnels:write'), (req, res) => {
    try {
      const comment = addBrainComment(req.body ?? {});
      res.status(201).json({ comment });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao adicionar comentário.' });
    }
  });

  app.post('/api/v1/brain/users', requireScope('funnels:write'), (req, res) => {
    try {
      const user = createBrainUser(req.body ?? {});
      res.status(201).json({ user });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao criar usuário.' });
    }
  });

  app.patch('/api/v1/brain/users/:id', requireScope('funnels:write'), (req, res) => {
    const user = updateBrainUser(String(req.params.id), req.body ?? {});
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    res.json({ user });
  });

  app.post('/api/v1/brain/auth/login', requireScope('funnels:write'), (req, res) => {
    const email = String(req.body?.email ?? '');
    const password = String(req.body?.password ?? '');
    const user = verifyBrainUserLogin(email, password);
    if (!user) {
      res.status(401).json({ error: 'E-mail ou senha inválidos.' });
      return;
    }
    res.json({ user });
  });

  app.post('/api/v1/brain/goals', requireScope('funnels:write'), (req, res) => {
    try {
      const goal = upsertBrainGoal(req.body ?? {});
      res.status(201).json({ goal });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao salvar meta.' });
    }
  });

  app.delete('/api/v1/brain/goals/:id', requireScope('funnels:write'), (req, res) => {
    const ok = deleteBrainGoal(String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Meta não encontrada.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.post('/api/v1/brain/rules', requireScope('funnels:write'), (req, res) => {
    try {
      const rule = createBrainRule(req.body ?? {});
      res.status(201).json({ rule });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao criar regra.' });
    }
  });

  app.patch('/api/v1/brain/rules/:id', requireScope('funnels:write'), (req, res) => {
    const rule = toggleBrainRule(String(req.params.id), Boolean(req.body?.active));
    if (!rule) {
      res.status(404).json({ error: 'Regra não encontrada.' });
      return;
    }
    res.json({ rule });
  });

  app.post('/api/v1/brain/rules/:id/run', requireScope('funnels:write'), (req, res) => {
    try {
      const proofs = triggerBrainRuleManually(String(req.params.id), String(req.body?.sampleTitle ?? 'Execução manual'));
      res.json({ proofs });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao executar regra.' });
    }
  });

  app.post('/api/v1/brain/retry-queue', requireScope('funnels:write'), (req, res) => {
    try {
      const job = enqueueRetryJob(req.body ?? {});
      res.status(201).json({ job });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao enfileirar job.' });
    }
  });

  app.post('/api/v1/brain/retry-queue/process', requireScope('funnels:write'), async (req, res) => {
    const forceJobId = typeof req.body?.jobId === 'string' ? req.body.jobId : undefined;
    const summary = await processRetryQueue({ forceJobId });
    res.json(summary);
  });

  app.patch('/api/v1/brain/retention', requireScope('funnels:write'), (req, res) => {
    const retention = updateRetentionPolicy(req.body ?? {});
    res.json({ retention });
  });

  app.post('/api/v1/brain/retention/sweep', requireScope('funnels:write'), (_req, res) => {
    const result = runRetentionSweep();
    res.json(result);
  });

  app.patch('/api/v1/brain/connectors/:id', requireScope('funnels:write'), (req, res) => {
    try {
      const connector = updateConnectorStatus(String(req.params.id), req.body ?? {});
      if (!connector) {
        res.status(404).json({ error: 'Conector não encontrado.' });
        return;
      }
      res.json({ connector });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao atualizar conector.' });
    }
  });

  app.post('/api/v1/brain/ai/ask', requireScope('funnels:read'), async (req, res) => {
    try {
      const question = String(req.body?.question ?? '').trim();
      if (!question) {
        res.status(400).json({ error: 'Digite uma pergunta para o Cérebro.' });
        return;
      }
      const answer = await askBusinessBrain({
        question,
        brandId: typeof req.body?.brandId === 'string' ? req.body.brandId : undefined,
        funnelId: typeof req.body?.funnelId === 'string' ? req.body.funnelId : undefined,
      });
      res.json(answer);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao consultar IA do Cérebro.' });
    }
  });

  app.post('/api/v1/brain/ai/digest', requireScope('funnels:read'), async (req, res) => {
    try {
      const brandId = typeof req.body?.brandId === 'string' ? req.body.brandId : undefined;
      const digest = await generateExecutiveDigest(brandId);
      res.json(digest);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao gerar resumo executivo.' });
    }
  });

}
