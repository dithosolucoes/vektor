import type { Request, Response } from 'express';
import { computeFunnelKPIs, computeLeadUrgency } from '../shared/funnelMath.ts';
import { NODE_CATALOG } from '../shared/types.ts';
import {
  addVariation,
  createOrUpsertLead,
  getFunnel,
  importFunnelFromJson,
  ingestFunnelEvent,
  listFunnels,
  summarizeFunnelForApi,
  toggleVariation,
  updateFunnelMetrics,
} from './store.ts';

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

export const MCP_TOOLS = [
  {
    name: 'list_funnels',
    description: 'Lista todos os funis cadastrados no VektorFunnel com métricas agregadas (tráfego, leads, compras, ROAS, receita e variações ativas).',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'get_funnel',
    description: 'Retorna a estrutura completa (nós, conexões/edges, % de conversão, KPIs e variações) de um funil específico pelo ID.',
    inputSchema: {
      type: 'object',
      properties: {
        funnelId: { type: 'string', description: 'ID do funil (ex: fnl-vsl-perpetuo)' },
      },
      required: ['funnelId'],
    },
  },
  {
    name: 'create_funnel_from_json',
    description: 'Cria ou substitui um funil completo no canvas a partir de um JSON estruturado (com auto-layout automático se x/y forem omitidos).',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Nome do funil' },
        description: { type: 'string', description: 'Descrição curta' },
        category: {
          type: 'string',
          enum: ['trafego', 'disparo', 'lancamento', 'perpetuo', 'high_ticket', 'ecommerce'],
        },
        mode: { type: 'string', enum: ['live', 'simulate'] },
        nodes: {
          type: 'array',
          description: `Lista de nós. Tipos válidos: ${NODE_CATALOG.map((c) => c.type).join(', ')}`,
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              type: { type: 'string' },
              label: { type: 'string' },
              subtitle: { type: 'string' },
              visitors: { type: 'number' },
              conversions: { type: 'number' },
              conversionRate: { type: 'number' },
              cost: { type: 'number' },
              revenue: { type: 'number' },
              avgTicket: { type: 'number' },
            },
            required: ['id', 'type', 'label'],
          },
        },
        edges: {
          type: 'array',
          description: 'Conexões entre nós (setas com % de conversão)',
          items: {
            type: 'object',
            properties: {
              source: { type: 'string' },
              target: { type: 'string' },
              label: { type: 'string' },
              conversionRate: { type: 'number' },
            },
            required: ['source', 'target'],
          },
        },
      },
      required: ['name', 'nodes', 'edges'],
    },
  },
  {
    name: 'update_funnel_metrics',
    description: 'Alimenta quantidades, taxas de conversão (%), custos e receita nos nós e setas de um funil existente.',
    inputSchema: {
      type: 'object',
      properties: {
        funnelId: { type: 'string' },
        nodes: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              nodeId: { type: 'string' },
              visitors: { type: 'number' },
              conversions: { type: 'number' },
              conversionRate: { type: 'number' },
              cost: { type: 'number' },
              revenue: { type: 'number' },
            },
            required: ['nodeId'],
          },
        },
      },
      required: ['funnelId', 'nodes'],
    },
  },
  {
    name: 'ingest_funnel_event',
    description: 'Registra um evento em tempo real (page_view, lead, purchase, dispatch_sent, dispatch_click) em um nó do funil.',
    inputSchema: {
      type: 'object',
      properties: {
        funnelId: { type: 'string' },
        nodeId: { type: 'string' },
        eventType: {
          type: 'string',
          enum: ['page_view', 'lead', 'purchase', 'dispatch_sent', 'dispatch_open', 'dispatch_click', 'call_booked'],
        },
        quantity: { type: 'number' },
        value: { type: 'number' },
        source: { type: 'string' },
      },
      required: ['funnelId', 'nodeId', 'eventType'],
    },
  },
  {
    name: 'create_variation',
    description: 'Cria uma nova variação de otimização em um funil para análise e ativação pelo usuário.',
    inputSchema: {
      type: 'object',
      properties: {
        funnelId: { type: 'string' },
        name: { type: 'string' },
        hypothesis: { type: 'string' },
        bottleneckDetected: { type: 'string' },
        expectedLiftPct: { type: 'number' },
        isActive: { type: 'boolean' },
        changesSummary: { type: 'array', items: { type: 'string' } },
      },
      required: ['funnelId', 'name', 'hypothesis'],
    },
  },
  {
    name: 'toggle_variation',
    description: 'Ativa ou desativa uma variação específica dentro de um funil.',
    inputSchema: {
      type: 'object',
      properties: {
        funnelId: { type: 'string' },
        variationId: { type: 'string' },
        isActive: { type: 'boolean' },
      },
      required: ['funnelId', 'variationId', 'isActive'],
    },
  },
  {
    name: 'list_hot_leads',
    description: 'Lista leads individuais ordenados pela fila quente (janela 24h WhatsApp expirando, follow-up vencido/iminente e classificação VIP/Quente).',
    inputSchema: {
      type: 'object',
      properties: {
        funnelId: { type: 'string' },
      },
      required: ['funnelId'],
    },
  },
  {
    name: 'upsert_lead',
    description: 'Cria ou atualiza um lead individual com etapa no funil, classificação, dono, janela 24h WhatsApp e prazo de follow-up.',
    inputSchema: {
      type: 'object',
      properties: {
        funnelId: { type: 'string' },
        name: { type: 'string' },
        phone: { type: 'string' },
        email: { type: 'string' },
        currentNodeId: { type: 'string' },
        classification: { type: 'string', enum: ['vip', 'quente', 'morno', 'frio'] },
        owner: { type: 'string' },
        lastMessage: { type: 'string' },
        nextStep: { type: 'string' },
        dealValue: { type: 'number' },
      },
      required: ['funnelId', 'name'],
    },
  },
];

export async function handleMcpGet(req: Request, res: Response): Promise<void> {
  const acceptsSse = req.headers.accept?.includes('text/event-stream');
  if (acceptsSse) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.write(`event: endpoint\ndata: ${JSON.stringify({ endpoint: '/api/mcp', protocolVersion: '2025-03-26' })}\n\n`);
    const timer = setInterval(() => {
      res.write(': keepalive\n\n');
    }, 25000);
    req.on('close', () => {
      clearInterval(timer);
    });
    return;
  }

  res.json({
    name: 'vektorfunnel-mcp',
    version: '1.0.0',
    protocolVersion: '2025-03-26',
    transport: 'streamable-http',
    tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
  });
}

export async function handleMcpPost(req: Request, res: Response): Promise<void> {
  const body = req.body as JsonRpcRequest;
  const id = body?.id ?? null;
  const method = body?.method;
  const params = (body?.params ?? {}) as Record<string, unknown>;

  if (!method) {
    res.status(400).json({
      jsonrpc: '2.0',
      id,
      error: { code: -32600, message: 'Invalid JSON-RPC request: missing method' },
    });
    return;
  }

  try {
    if (method === 'initialize') {
      res.json({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2025-03-26',
          capabilities: {
            tools: { listChanged: false },
            resources: { subscribe: false, listChanged: false },
          },
          serverInfo: {
            name: 'vektorfunnel-mcp',
            version: '1.0.0',
          },
        },
      });
      return;
    }

    if (method === 'notifications/initialized') {
      res.status(204).end();
      return;
    }

    if (method === 'tools/list') {
      res.json({
        jsonrpc: '2.0',
        id,
        result: { tools: MCP_TOOLS },
      });
      return;
    }

    if (method === 'resources/list') {
      const funnels = await listFunnels();
      res.json({
        jsonrpc: '2.0',
        id,
        result: {
          resources: funnels.map((f) => ({
            uri: `vektor://funnels/${f.id}`,
            name: f.name,
            description: f.description || `Funil ${f.category} com ${f.nodes.length} nós`,
            mimeType: 'application/json',
          })),
        },
      });
      return;
    }

    if (method === 'resources/read') {
      const uri = String(params.uri ?? '');
      const funnelId = uri.replace('vektor://funnels/', '');
      const funnel = await getFunnel(funnelId);
      if (!funnel) {
        res.json({
          jsonrpc: '2.0',
          id,
          error: { code: -32002, message: `Recurso não encontrado: ${uri}` },
        });
        return;
      }
      res.json({
        jsonrpc: '2.0',
        id,
        result: {
          contents: [
            {
              uri,
              mimeType: 'application/json',
              text: JSON.stringify({ ...funnel, kpis: computeFunnelKPIs(funnel) }, null, 2),
            },
          ],
        },
      });
      return;
    }

    if (method === 'tools/call') {
      const toolName = String(params.name ?? '');
      const args = (params.arguments ?? {}) as Record<string, unknown>;
      const output = await executeMcpTool(toolName, args);

      res.json({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(output, null, 2) }],
        },
      });
      return;
    }

    res.json({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro interno no servidor MCP';
    res.json({
      jsonrpc: '2.0',
      id,
      error: { code: -32000, message },
    });
  }
}

export async function executeMcpTool(toolName: string, args: Record<string, unknown>): Promise<unknown> {
  switch (toolName) {
    case 'list_funnels': {
      const all = await listFunnels();
      return { funnels: all.map(summarizeFunnelForApi) };
    }

    case 'get_funnel': {
      const funnelId = String(args.funnelId ?? '');
      const funnel = await getFunnel(funnelId);
      if (!funnel) throw new Error(`Funil "${funnelId}" não encontrado.`);
      return { ...funnel, kpis: computeFunnelKPIs(funnel) };
    }

    case 'create_funnel_from_json': {
      const created = await importFunnelFromJson(args);
      return {
        status: 'created',
        funnel: summarizeFunnelForApi(created),
        nodesCount: created.nodes.length,
        edgesCount: created.edges.length,
      };
    }

    case 'update_funnel_metrics': {
      const funnelId = String(args.funnelId ?? '');
      const nodes = Array.isArray(args.nodes) ? args.nodes : [];
      const updated = await updateFunnelMetrics(funnelId, {
        nodes: nodes as Parameters<typeof updateFunnelMetrics>[1]['nodes'],
      });
      if (!updated) throw new Error(`Funil "${funnelId}" não encontrado.`);
      return { status: 'updated', kpis: computeFunnelKPIs(updated) };
    }

    case 'ingest_funnel_event': {
      const funnelId = String(args.funnelId ?? '');
      const nodeId = String(args.nodeId ?? '');
      const eventType = String(args.eventType ?? 'page_view') as
        | 'page_view'
        | 'lead'
        | 'purchase'
        | 'dispatch_sent'
        | 'dispatch_open'
        | 'dispatch_click'
        | 'call_booked';
      const updated = await ingestFunnelEvent(funnelId, {
        nodeId,
        eventType,
        quantity: Number(args.quantity ?? 1),
        value: Number(args.value ?? 0),
        source: String(args.source ?? 'mcp_client'),
      });
      if (!updated) throw new Error(`Funil "${funnelId}" não encontrado.`);
      return { status: 'ingested', kpis: computeFunnelKPIs(updated) };
    }

    case 'create_variation': {
      const funnelId = String(args.funnelId ?? '');
      const funnel = await getFunnel(funnelId);
      if (!funnel) throw new Error(`Funil "${funnelId}" não encontrado.`);
      const kpis = computeFunnelKPIs(funnel);
      const lift = Number(args.expectedLiftPct ?? 15);
      const created = await addVariation(funnelId, {
        name: String(args.name ?? 'Variação via MCP'),
        hypothesis: String(args.hypothesis ?? ''),
        bottleneckDetected: String(args.bottleneckDetected ?? 'Identificado via agente MCP'),
        isActive: Boolean(args.isActive ?? false),
        source: 'mcp',
        expectedLiftPct: lift,
        projectedRevenueDelta: Math.round(kpis.totalRevenue * (lift / 100)),
        projectedConversionRate: Number((kpis.globalConversionRate * (1 + lift / 100)).toFixed(2)),
        changesSummary: Array.isArray(args.changesSummary) ? args.changesSummary.map(String) : [],
        nodes: funnel.nodes,
        edges: funnel.edges,
      });
      return { status: 'created', variation: created };
    }

    case 'toggle_variation': {
      const funnelId = String(args.funnelId ?? '');
      const variationId = String(args.variationId ?? '');
      const isActive = Boolean(args.isActive);
      const updated = await toggleVariation(funnelId, variationId, isActive);
      if (!updated) throw new Error('Variação ou funil não encontrado.');
      return { status: 'updated', variation: updated };
    }

    case 'list_hot_leads': {
      const funnelId = String(args.funnelId ?? '');
      const funnel = await getFunnel(funnelId);
      if (!funnel) throw new Error(`Funil "${funnelId}" não encontrado.`);
      const sorted = [...(funnel.leads ?? [])]
        .map((lead) => ({ ...lead, urgency: computeLeadUrgency(lead) }))
        .sort((a, b) => b.urgency.urgencyScore - a.urgency.urgencyScore);
      return { leads: sorted };
    }

    case 'upsert_lead': {
      const funnelId = String(args.funnelId ?? '');
      const res = await createOrUpsertLead(funnelId, {
        name: String(args.name ?? 'Lead MCP'),
        phone: args.phone ? String(args.phone) : undefined,
        email: args.email ? String(args.email) : undefined,
        currentNodeId: args.currentNodeId ? String(args.currentNodeId) : undefined,
        classification: args.classification as 'vip' | 'quente' | 'morno' | 'frio' | undefined,
        owner: args.owner ? String(args.owner) : undefined,
        lastMessage: args.lastMessage ? String(args.lastMessage) : undefined,
        nextStep: args.nextStep ? String(args.nextStep) : undefined,
        dealValue: args.dealValue !== undefined ? Number(args.dealValue) : undefined,
        source: 'mcp_agent',
      });
      if (!res) throw new Error(`Funil "${funnelId}" não encontrado.`);
      return { status: 'upserted', lead: res.lead };
    }

    default:
      throw new Error(`Ferramenta MCP desconhecida: ${toolName}`);
  }
}
