import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  addBrainAttachment,
  addBrainComment,
  cloneBrainItem,
  createBrainItem,
  createBrainLink,
  createBrainTemplate,
  createBrainUser,
  decideBrainItemApproval,
  deleteBrainItem,
  enqueueRetryJob,
  exportBrainBundle,
  getBacklinksForEntity,
  getBrainState,
  importBrainBundle,
  processRetryQueue,
  promoteBrainIdea,
  removeBrainAttachment,
  resetBrainCacheForTests,
  resolveBrainAttachmentFile,
  restoreBrainItemVersion,
  runPlaybookIntoTasks,
  runRetentionSweep,
  searchUniverse,
  updateBrainItem,
  updateBrainTask,
  updateRetentionPolicy,
  verifyBrainUserLogin,
} from '../src/server/brainStore.ts';
import { askBusinessBrain } from '../src/server/brainAi.ts';
import { computeIdeaScore, pluralizePt } from '../src/shared/brainTypes.ts';

const BRAIN_FILE = path.resolve(process.cwd(), 'data/vektor-brain.json');
let priorContent: string | null = null;

beforeAll(() => {
  if (fs.existsSync(BRAIN_FILE)) {
    priorContent = fs.readFileSync(BRAIN_FILE, 'utf8');
  }
  resetBrainCacheForTests();
});

afterAll(() => {
  if (priorContent !== null) {
    fs.writeFileSync(BRAIN_FILE, priorContent, 'utf8');
  } else if (fs.existsSync(BRAIN_FILE)) {
    fs.unlinkSync(BRAIN_FILE);
  }
  resetBrainCacheForTests();
});

describe('Universal Business Brain QA Suite', () => {
  it('handles pluralization and idea scoring accurately', () => {
    expect(pluralizePt(1, 'dia', 'dias')).toBe('1 dia');
    expect(pluralizePt(2, 'dia', 'dias')).toBe('2 dias');
    expect(pluralizePt(1, 'venda', 'vendas')).toBe('1 venda');
    expect(pluralizePt(0, 'conexão', 'conexões')).toBe('0 conexões');
    expect(computeIdeaScore(9, 3, 8).score).toBe(24);
  });

  it('creates items from configurable templates, records versions, restores rollback, clones, and tracks bidirectional links', () => {
    const tpl = createBrainTemplate({
      name: 'QA Molde Universal',
      kind: 'document',
      description: 'Teste de molde configurável',
      defaultTags: ['qa-tpl'],
      defaultBlocks: [{ id: 'b1', type: 'text', content: 'Conteúdo base' }],
      defaultCustomFields: [{ key: 'Área', value: 'Geral' }],
    });

    const item = createBrainItem({
      kind: 'document',
      title: 'Documento Mestre QA',
      templateId: tpl.id,
      customTypeLabel: 'Especificação Livre',
    });
    expect(item.blocks.length).toBe(1);
    expect(item.tags).toContain('qa-tpl');

    const updated = updateBrainItem(item.id, {
      title: 'Documento Mestre QA v2',
      blocks: [{ id: 'b1', type: 'text', content: 'Conteúdo atualizado' }],
      savedBy: 'QA Bot',
    });
    expect(updated?.versions.length).toBe(1);

    const restored = restoreBrainItemVersion(item.id, updated!.versions[0].id, 'QA Bot');
    expect(restored?.title).toBe('Documento Mestre QA');

    const cloned = cloneBrainItem(item.id, { title: 'Documento Adaptado Marca B' });
    expect(cloned).toBeTruthy();

    createBrainLink({
      sourceType: 'item',
      sourceId: item.id,
      targetType: 'item',
      targetId: cloned!.id,
      relation: 'supports',
    });

    const backlinks = getBacklinksForEntity('item', cloned!.id);
    expect(backlinks.incoming.length).toBeGreaterThanOrEqual(1);

    deleteBrainItem(item.id);
    deleteBrainItem(cloned!.id);
  });

  it('promotes ideas, executes playbooks into real tasks, triggers automation rules with execution proofs, and logs learning when status becomes winner', () => {
    const idea = createBrainItem({
      kind: 'idea',
      title: 'Hipótese QA Teste',
      ideaScore: { impact: 9, effort: 2, confidence: 8 },
    });
    const promoted = promoteBrainIdea(idea.id, 'task', 'QA');
    expect(promoted?.createdTask).toBeTruthy();
    expect(promoted?.createdTask?.priority).toBe('alta');

    const stateAfterPromote = getBrainState();
    expect(stateAfterPromote.proofs.some((p) => p.source === 'rule')).toBe(true);

    const playbook = createBrainItem({
      kind: 'playbook',
      title: 'SOP QA',
      blocks: [
        {
          id: 'ckb',
          type: 'checklist',
          items: [
            { id: 'c1', text: 'Passo QA 1', done: false },
            { id: 'c2', text: 'Passo QA 2', done: false },
          ],
        },
      ],
    });
    const generatedTasks = runPlaybookIntoTasks(playbook.id, { assigneeName: 'QA Runner' });
    expect(generatedTasks.length).toBe(2);
    const doneTask = updateBrainTask(generatedTasks[0].id, { status: 'done' });
    expect(doneTask?.status).toBe('done');

    // Status change to 'vencedor' should trigger seed learning rule
    const beforeLearnings = getBrainState().items.filter((i) => i.kind === 'learning').length;
    updateBrainItem(playbook.id, { status: 'vencedor' });
    const afterLearnings = getBrainState().items.filter((i) => i.kind === 'learning').length;
    expect(afterLearnings).toBeGreaterThan(beforeLearnings);
  });

  it('enforces safe file attachment allowlist and prevents path traversal', () => {
    const item = createBrainItem({ kind: 'asset', title: 'Ativo com Anexo QA' });
    expect(() =>
      addBrainAttachment(item.id, {
        fileName: 'evil.svg',
        mimeType: 'image/svg+xml',
        contentBase64: Buffer.from('<svg onload=alert(1)></svg>').toString('base64'),
      }),
    ).toThrow(/não permitido/i);

    expect(() =>
      addBrainAttachment(item.id, {
        fileName: 'hack.html',
        mimeType: 'text/html',
        contentBase64: Buffer.from('<script>alert(1)</script>').toString('base64'),
      }),
    ).toThrow(/não permitido/i);

    const safe = addBrainAttachment(item.id, {
      fileName: '../../relatorio_qa.txt',
      mimeType: 'text/plain',
      contentBase64: Buffer.from('Conteúdo QA seguro').toString('base64'),
    });
    expect(safe.fileName).toBe('relatorio_qa.txt');
    const resolved = resolveBrainAttachmentFile(item.id, safe.id);
    expect(resolved?.filePath).toBeTruthy();
    expect(removeBrainAttachment(item.id, safe.id)).toBe(true);
    deleteBrainItem(item.id);
  });

  it('handles scrypt password hashing, formal approvals, comments with mentions, retry queue safety, retention sweep, universal search, portability, and AI fallback', async () => {
    const user = createBrainUser({
      name: 'QA User',
      email: 'qa.user@example.com',
      role: 'strategist',
      password: 'StrongPassword123',
    });
    expect(user.hasPassword).toBe(true);
    expect(verifyBrainUserLogin('qa.user@example.com', 'WrongPassword')).toBeNull();
    expect(verifyBrainUserLogin('qa.user@example.com', 'StrongPassword123')?.id).toBe(user.id);

    const doc = createBrainItem({ kind: 'document', title: 'Política Interna Alfa' });
    const reqApproval = decideBrainItemApproval(doc.id, 'request', 'QA User', 'Revisar');
    expect(reqApproval?.approvalStatus).toBe('pending');
    const approved = decideBrainItemApproval(doc.id, 'approve', 'QA User', 'Aprovado');
    expect(approved?.approvalStatus).toBe('approved');

    const comment = addBrainComment({
      targetType: 'item',
      targetId: doc.id,
      authorName: 'QA User',
      content: 'Alinhado com @Ana para execução.',
    });
    expect(comment.mentions).toContain('Ana');

    // Retry queue blocks private/local URLs
    expect(() =>
      enqueueRetryJob({
        kind: 'outbound_webhook',
        label: 'Local Hook',
        targetUrl: 'http://127.0.0.1:9999/hook',
        payload: {},
      }),
    ).toThrow(/segurança/i);

    const internalJob = enqueueRetryJob({
      kind: 'automation_rule',
      label: 'Job Interno QA',
      payload: { ok: true },
    });
    const proc = await processRetryQueue({ forceJobId: internalJob.id });
    expect(proc.succeeded).toBe(1);

    // Retention sweep clears expired items
    const expired = createBrainItem({ kind: 'note', title: 'Nota Expirada QA', retentionDays: 1 });
    updateBrainItem(expired.id, { expiresAt: new Date(Date.now() - 3600000).toISOString(), recordVersion: false });
    updateRetentionPolicy({ archivedItemsDays: 30, executionProofsDays: 30, resolvedTasksDays: 30 });
    const sweep = runRetentionSweep();
    expect(sweep.removedItems).toBeGreaterThanOrEqual(1);

    // Universal search
    const hits = await searchUniverse('Política Interna Alfa');
    expect(hits.some((h) => h.id === doc.id)).toBe(true);

    // Portability export/import
    const bundle = exportBrainBundle();
    expect(bundle.brain.items.length).toBeGreaterThan(0);
    const imported = importBrainBundle({
      brain: {
        items: [{ ...doc, id: 'itm-portable-qa', title: 'Portado QA' }],
      },
    });
    expect(imported.itemsCount).toBeGreaterThan(0);

    // Contextual AI (verify deterministic fallback completes instantaneously without external call)
    const savedKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const aiRes = await askBusinessBrain({ question: 'Qual o maior gargalo e o que já decidimos?' });
      expect(aiRes.usedFallback).toBe(true);
      expect(aiRes.answer.length).toBeGreaterThan(20);
      expect(aiRes.sourcesCount.items).toBeGreaterThan(0);
    } finally {
      if (savedKey !== undefined) process.env.GEMINI_API_KEY = savedKey;
    }
  });
});
