import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { autoLayoutFunnel } from '../shared/autoLayout.ts';
import { computeFunnelKPIs, simulateFunnelFlow } from '../shared/funnelMath.ts';
import type { Funnel, FunnelEdge, FunnelNode, FunnelVariation, NodeTypeId } from '../shared/types.ts';
import { NODE_CATALOG } from '../shared/types.ts';
import { createInteractionWithFallback } from './aiArchitect.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY não configurada no ambiente do servidor. Configure em Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

interface AiVariationSuggestionRaw {
  name: string;
  hypothesis: string;
  bottleneckDetected: string;
  expectedLiftPct: number;
  changesSummary: string[];
  edgeUpdates: Array<{
    edgeId: string;
    newConversionRate: number;
    newLabel?: string;
  }>;
  newNodes?: Array<{
    id: string;
    type: string;
    label: string;
    subtitle?: string;
    connectFromNodeId: string;
    connectToNodeId?: string;
    edgeConversionRate: number;
    edgeLabel?: string;
    avgTicket?: number;
  }>;
}

export async function generateAiVariationsForFunnel(
  funnel: Funnel,
  focusGoal?: string,
): Promise<FunnelVariation[]> {
  const ai = getAiClient();
  const kpis = computeFunnelKPIs(funnel);

  const funnelContext = {
    name: funnel.name,
    category: funnel.category,
    kpis,
    nodes: funnel.nodes.map((n) => ({
      id: n.id,
      type: n.type,
      category: n.category,
      label: n.label,
      visitors: n.metrics.visitors,
      conversions: n.metrics.conversions,
      conversionRate: n.metrics.conversionRate,
      cost: n.metrics.cost,
      revenue: n.metrics.revenue,
      avgTicket: n.metrics.avgTicket,
    })),
    edges: funnel.edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.label,
      conversionRate: e.conversionRate,
      volume: e.volume,
    })),
  };

  const validTypes = NODE_CATALOG.map((c) => c.type).join(', ');

  const prompt = `Você é um estrategista sênior de funis digitais e CRO (Conversion Rate Optimization).
Analise o funil abaixo e gere EXATAMENTE 2 variações inteligentes e acionáveis para testar e melhorar a receita e conversão.
${focusGoal ? `Objetivo específico do usuário: ${focusGoal}` : ''}

Dados atuais do funil:
${JSON.stringify(funnelContext, null, 2)}

Tipos válidos de nós caso adicione novos nós: ${validTypes}

Regras obrigatórias:
- Identifique gargalos reais nos percentuais de passagem entre nós (edges) ou falta de etapas de recuperação / monetização (ex: order_bump, upsell, downsell, whatsapp_flow, email_sequence, presell, split_ab).
- Cada variação deve alterar parâmetros realistas (ex: melhorar conversão de uma seta específica) e/ou adicionar até 1-2 novos nós conectados ao grafo existente usando IDs reais dos nós existentes.
- Responda em Português (Brasil), com números realistas e diretos ao ponto.`;

  const interaction = await createInteractionWithFallback(
    ai,
    {
      input: prompt,
      system_instruction:
        'Responda apenas com JSON válido conforme o schema especificado. Seja analítico, prático e focado em CRO e funis digitais.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              hypothesis: { type: 'string' },
              bottleneckDetected: { type: 'string' },
              expectedLiftPct: { type: 'number' },
              changesSummary: { type: 'array', items: { type: 'string' } },
              edgeUpdates: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    edgeId: { type: 'string' },
                    newConversionRate: { type: 'number' },
                    newLabel: { type: 'string' },
                  },
                  required: ['edgeId', 'newConversionRate'],
                },
              },
              newNodes: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    type: { type: 'string' },
                    label: { type: 'string' },
                    subtitle: { type: 'string' },
                    connectFromNodeId: { type: 'string' },
                    connectToNodeId: { type: 'string' },
                    edgeConversionRate: { type: 'number' },
                    edgeLabel: { type: 'string' },
                    avgTicket: { type: 'number' },
                  },
                  required: ['id', 'type', 'label', 'connectFromNodeId', 'edgeConversionRate'],
                },
              },
            },
            required: ['name', 'hypothesis', 'bottleneckDetected', 'expectedLiftPct', 'changesSummary', 'edgeUpdates'],
          },
        },
      },
    },
    45000,
  );

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('A IA não retornou resposta estruturada para as variações.');
  }

  const suggestions = JSON.parse(rawText) as AiVariationSuggestionRaw[];
  const catalogMap = new Map(NODE_CATALOG.map((c) => [c.type, c]));
  const baseRev = kpis.totalRevenue;
  const now = new Date().toISOString();

  return suggestions.slice(0, 3).map((sug) => {
    const clonedNodes: FunnelNode[] = JSON.parse(JSON.stringify(funnel.nodes));
    const clonedEdges: FunnelEdge[] = JSON.parse(JSON.stringify(funnel.edges));

    for (const eu of sug.edgeUpdates ?? []) {
      const targetEdge = clonedEdges.find((e) => e.id === eu.edgeId);
      if (targetEdge) {
        targetEdge.conversionRate = Math.max(1, Math.min(100, Number(eu.newConversionRate)));
        if (eu.newLabel) targetEdge.label = eu.newLabel;
      }
    }

    for (const nn of sug.newNodes ?? []) {
      const srcNode = clonedNodes.find((n) => n.id === nn.connectFromNodeId);
      if (!srcNode) continue;

      const resolvedType = catalogMap.has(nn.type as NodeTypeId) ? (nn.type as NodeTypeId) : 'whatsapp_flow';
      const cat = catalogMap.get(resolvedType);
      const newId = `${nn.id}-${crypto.randomBytes(2).toString('hex')}`;

      clonedNodes.push({
        id: newId,
        type: resolvedType,
        category: cat?.category ?? 'action',
        label: nn.label,
        subtitle: nn.subtitle ?? 'Etapa sugerida pela IA',
        x: srcNode.x + 280,
        y: srcNode.y + 155,
        externalSource: 'ai_variation',
        metrics: {
          visitors: 0,
          conversions: 0,
          conversionRate: nn.edgeConversionRate,
          cost: 0,
          revenue: 0,
          avgTicket: nn.avgTicket,
        },
      });

      clonedEdges.push({
        id: `e-ai-${crypto.randomBytes(3).toString('hex')}`,
        source: srcNode.id,
        target: newId,
        label: nn.edgeLabel ?? `${nn.edgeConversionRate}%`,
        conversionRate: Math.max(1, Math.min(100, nn.edgeConversionRate)),
        volume: 0,
      });

      if (nn.connectToNodeId && clonedNodes.some((n) => n.id === nn.connectToNodeId)) {
        clonedEdges.push({
          id: `e-ai-${crypto.randomBytes(3).toString('hex')}`,
          source: newId,
          target: nn.connectToNodeId,
          label: 'Conversão',
          conversionRate: 18,
          volume: 0,
        });
      }
    }

    const layouted = autoLayoutFunnel(clonedNodes, clonedEdges);
    const simulated = simulateFunnelFlow(layouted, clonedEdges);
    const nextKpis = computeFunnelKPIs({ nodes: simulated.nodes, edges: simulated.edges });
    const revenueDelta = Math.round(nextKpis.totalRevenue - baseRev);

    return {
      id: `var-${crypto.randomBytes(4).toString('hex')}`,
      funnelId: funnel.id,
      name: sug.name,
      hypothesis: sug.hypothesis,
      bottleneckDetected: sug.bottleneckDetected,
      isActive: false,
      source: 'ai_suggested',
      expectedLiftPct: Number(sug.expectedLiftPct.toFixed(1)),
      projectedRevenueDelta: revenueDelta !== 0 ? revenueDelta : Math.round(baseRev * (sug.expectedLiftPct / 100)),
      projectedConversionRate: nextKpis.globalConversionRate || kpis.globalConversionRate,
      changesSummary: sug.changesSummary,
      nodes: simulated.nodes,
      edges: simulated.edges,
      createdAt: now,
    };
  });
}
