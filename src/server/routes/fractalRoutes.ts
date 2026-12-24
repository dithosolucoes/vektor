import type { Express, RequestHandler } from 'express';
import { z } from 'zod';
import { generateAiSubfunnelForNode } from '../aiArchitect.ts';
import { getBrainState } from '../brainStore.ts';
import {
  listCustomBlocks,
  removeCustomBlock,
  upsertCustomBlock,
} from '../customBlocksStore.ts';
import {
  createSubfunnelForEntity,
  feedIncrementalJson,
  getBrandContextForAi,
  getFunnel,
  getLayeredJsonForWorkspace,
  linkExistingSubfunnel,
  listFunnels,
  syncNodeRollupFromChild,
  unlinkSubfunnelFromEntity,
} from '../store.ts';
import type { FunnelBlockTemplate } from '../../shared/funnelBlocks.ts';
import type { FunnelOwnerEntityType } from '../../shared/types.ts';

export function registerFractalRoutes(
  app: Express,
  requireScope: (requiredScope?: string) => RequestHandler,
): void {
  const ownerTypeSchema = z.enum([
    'company',
    'brand',
    'product',
    'funnel',
    'zone',
    'node',
    'variation',
    'brain_item',
    'task',
    'goal',
    'creative',
    'script',
    'test',
    'asset',
  ]);

  app.get('/api/v1/fractal/layered-json', requireScope('funnels:read'), async (req, res) => {
    try {
      const funnelId = typeof req.query.funnelId === 'string' ? req.query.funnelId : undefined;
      const bundle = await getLayeredJsonForWorkspace(funnelId);
      res.json(bundle);
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao gerar JSON em camadas.' });
    }
  });

  app.post('/api/v1/fractal/subfunnels', requireScope('funnels:write'), async (req, res) => {
    try {
      const parsed = z
        .object({
          name: z.string().max(160).optional(),
          description: z.string().max(500).optional(),
          ownerEntityType: ownerTypeSchema,
          ownerEntityId: z.string().min(1),
          ownerEntityLabel: z.string().min(1).max(160),
          parentFunnelId: z.string().optional(),
          companyId: z.string().optional(),
          brandId: z.string().optional(),
          category: z.enum(['trafego', 'disparo', 'lancamento', 'perpetuo', 'high_ticket', 'ecommerce']).optional(),
          migrateLegacySubflow: z.boolean().optional(),
          syncMode: z.enum(['manual', 'rollup']).optional(),
          emptyMode: z.boolean().optional(),
        })
        .parse(req.body);
      const result = await createSubfunnelForEntity(parsed as {
        name?: string;
        description?: string;
        ownerEntityType: FunnelOwnerEntityType;
        ownerEntityId: string;
        ownerEntityLabel: string;
        parentFunnelId?: string;
        companyId?: string;
        brandId?: string;
        category?: 'trafego' | 'disparo' | 'lancamento' | 'perpetuo' | 'high_ticket' | 'ecommerce';
        migrateLegacySubflow?: boolean;
        syncMode?: 'manual' | 'rollup';
        emptyMode?: boolean;
      });
      res.status(201).json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao criar subfunil.' });
    }
  });

  app.post('/api/v1/fractal/subfunnels/ai-generate', requireScope('funnels:write'), async (req, res) => {
    try {
      const parsed = z
        .object({
          parentFunnelId: z.string().min(1),
          nodeId: z.string().min(1),
          syncMode: z.enum(['manual', 'rollup']).optional(),
        })
        .parse(req.body);

      const parentFunnel = await getFunnel(parsed.parentFunnelId);
      if (!parentFunnel) {
        res.status(404).json({ error: 'Funil principal não encontrado.' });
        return;
      }
      const targetNode = parentFunnel.nodes.find((n) => n.id === parsed.nodeId);
      if (!targetNode) {
        res.status(404).json({ error: 'Etapa não encontrada no funil principal.' });
        return;
      }

      const [allFunnels, brandContext, brainState] = await Promise.all([
        listFunnels(),
        getBrandContextForAi(parentFunnel.brandId),
        getBrainState(),
      ]);

      const relatedFunnels = allFunnels.filter(
        (f) => f.id !== parentFunnel.id && (f.parentFunnelId === parentFunnel.id || (parentFunnel.brandId && f.brandId === parentFunnel.brandId)),
      );

      // Build compact complete Brain summary so AI understands the entire company context
      const brainSummaryParts: string[] = [];
      if (brainState.goals?.length) {
        brainSummaryParts.push(
          `METAS / OKRs:\n${brainState.goals
            .slice(0, 10)
            .map((g) => `- ${g.title}: ${g.currentValue}/${g.targetValue} ${g.unit} (${g.periodLabel})`)
            .join('\n')}`,
        );
      }
      if (brainState.items?.length) {
        const prioritizedItems = [...brainState.items]
          .sort((a, b) => {
            const aMatch = a.funnelId === parentFunnel.id || a.nodeId === targetNode.id ? -1 : 0;
            const bMatch = b.funnelId === parentFunnel.id || b.nodeId === targetNode.id ? -1 : 0;
            return aMatch - bMatch;
          })
          .slice(0, 18);
        brainSummaryParts.push(
          `ITENS DO CÉREBRO (Ideias, Playbooks, Docs, Estratégia):\n${prioritizedItems
            .map((it) => `- [${it.kind}/${it.status}] ${it.title}: ${(it.summary || '').slice(0, 160)}`)
            .join('\n')}`,
        );
      }
      if (brainState.tasks?.length) {
        brainSummaryParts.push(
          `TAREFAS ATIVAS:\n${brainState.tasks
            .filter((t) => t.status !== 'done')
            .slice(0, 10)
            .map((t) => `- [${t.priority}] ${t.title}`)
            .join('\n')}`,
        );
      }

      const generated = await generateAiSubfunnelForNode({
        parentFunnel,
        targetNode,
        relatedFunnels,
        brandContext,
        brainSummary: brainSummaryParts.join('\n\n'),
      });

      const created = await createSubfunnelForEntity({
        name: generated.name,
        description: generated.description,
        ownerEntityType: 'node',
        ownerEntityId: targetNode.id,
        ownerEntityLabel: targetNode.label,
        parentFunnelId: parentFunnel.id,
        companyId: parentFunnel.companyId,
        brandId: parentFunnel.brandId,
        category: parentFunnel.category,
        syncMode: parsed.syncMode ?? 'manual',
        nodes: generated.nodes,
        edges: generated.edges,
        zones: generated.zones,
      });

      res.status(201).json({
        ...created,
        rationale: generated.rationale,
      });
    } catch (err: unknown) {
      console.error('AI subfunnel generation failed:', err);
      const message = err instanceof Error ? err.message : 'Erro ao gerar subfunil com IA.';
      res.status(500).json({ error: message });
    }
  });

  // ========================================================================
  // Custom Saved Flow Blocks (persisted on server)
  // ========================================================================
  const customBlockSchema = z.object({
    id: z.string().min(1).max(120),
    title: z.string().min(1).max(160),
    subtitle: z.string().max(400).default(''),
    badgeType: z.string().min(1).max(80),
    tag: z.string().max(80).default('Personalizado'),
    createdAt: z.string().optional(),
    nodes: z.array(z.any()).min(1).max(80),
    edges: z.array(z.any()).max(200).default([]),
  });

  app.get('/api/v1/custom-blocks', requireScope('funnels:read'), (_req, res) => {
    res.json({ blocks: listCustomBlocks() });
  });

  app.post('/api/v1/custom-blocks', requireScope('funnels:write'), (req, res) => {
    try {
      const parsed = customBlockSchema.parse(req.body);
      const blocks = upsertCustomBlock(parsed as FunnelBlockTemplate);
      res.status(201).json({ blocks });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Bloco personalizado inválido.' });
    }
  });

  app.delete('/api/v1/custom-blocks/:id', requireScope('funnels:write'), (req, res) => {
    const blockId = String(req.params.id ?? '').trim();
    if (!blockId) {
      res.status(400).json({ error: 'ID do bloco obrigatório.' });
      return;
    }
    const blocks = removeCustomBlock(blockId);
    res.json({ blocks });
  });

  app.post('/api/v1/fractal/link', requireScope('funnels:write'), async (req, res) => {
    try {
      const parsed = z
        .object({
          childFunnelId: z.string().min(1),
          ownerEntityType: ownerTypeSchema,
          ownerEntityId: z.string().min(1),
          ownerEntityLabel: z.string().max(160).optional(),
          parentFunnelId: z.string().optional(),
          relation: z.enum(['owned', 'linked']).optional(),
          syncMode: z.enum(['manual', 'rollup']).optional(),
        })
        .parse(req.body);
      const result = await linkExistingSubfunnel(parsed);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao vincular subfunil.' });
    }
  });

  app.post('/api/v1/fractal/unlink', requireScope('funnels:write'), async (req, res) => {
    try {
      const parsed = z
        .object({
          ownerEntityType: ownerTypeSchema,
          ownerEntityId: z.string().min(1),
          parentFunnelId: z.string().optional(),
        })
        .parse(req.body);
      const result = await unlinkSubfunnelFromEntity(parsed);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao desvincular subfunil.' });
    }
  });

  app.post('/api/v1/fractal/rollup', requireScope('funnels:write'), async (req, res) => {
    try {
      const parsed = z
        .object({
          parentFunnelId: z.string().min(1),
          nodeId: z.string().min(1),
        })
        .parse(req.body);
      const result = await syncNodeRollupFromChild(parsed.parentFunnelId, parsed.nodeId);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao sincronizar roll-up.' });
    }
  });

  app.post('/api/v1/fractal/feed-json', requireScope('funnels:write'), async (req, res) => {
    try {
      const parsed = z
        .object({
          mode: z.enum(['attach_child', 'merge_current', 'replace_current']),
          targetOwnerType: ownerTypeSchema.optional(),
          targetOwnerId: z.string().optional(),
          targetOwnerLabel: z.string().max(160).optional(),
          targetFunnelId: z.string().optional(),
          payload: z.unknown(),
        })
        .parse(req.body);
      const result = await feedIncrementalJson(parsed);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao alimentar JSON incremental.' });
    }
  });

}
