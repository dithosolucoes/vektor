import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import {
  autoLayoutWithZones,
  expandZonesToFitNodes,
  findNonOverlappingNodePosition,
  resolveNodeRef,
} from '../shared/autoLayout.ts';
import { sanitizeNodeSpec } from '../shared/extendedNodeSpecs.ts';
import { getNodeDefaultDimensions, inferEdgeKind } from '../shared/funnelMath.ts';
import {
  NODE_CATALOG,
  type EdgeKind,
  type Funnel,
  type FunnelDocumentRecord,
  type FunnelEdge,
  type FunnelNode,
  type FunnelZone,
  type NodeOpsRules,
  type NodeTypeId,
} from '../shared/types.ts';

export function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY não configurada no ambiente do servidor. Configure em Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

let hydrogenCooldownUntil = 0;

function isRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const rec = err as Record<string, unknown>;
  const status = Number(rec.status ?? rec.statusCode ?? 0);
  const msg = String(rec.message ?? '').toLowerCase();
  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('rate limit') ||
    msg.includes('too_many_requests') ||
    msg.includes('resource_exhausted')
  );
}

function shouldFallbackFromHydrogen(err: unknown): boolean {
  if (isRateLimitError(err)) return true;
  if (!err || typeof err !== 'object') return false;
  const rec = err as Record<string, unknown>;
  const status = Number(rec.status ?? rec.statusCode ?? 0);
  const msg = String(rec.message ?? '').toLowerCase();
  return (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes('503') ||
    msg.includes('high demand') ||
    msg.includes('unavailable') ||
    msg.includes('overloaded') ||
    msg.includes('timeout')
  );
}

export function formatFriendlyGeminiError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const lower = msg.toLowerCase();
  if (isRateLimitError(err)) {
    return 'Cota da chave Gemini atingida no momento (429). Aguarde alguns instantes ou selecione uma chave com faturamento ativo em Settings > Secrets.';
  }
  if (lower.includes('503') || lower.includes('high demand') || lower.includes('unavailable')) {
    return 'O modelo Gemini está com alta demanda temporária no momento. Tente novamente em alguns segundos.';
  }
  if (lower.includes('permission_denied') || lower.includes('api_key_invalid') || lower.includes('403') || lower.includes('401')) {
    return 'Chave GEMINI_API_KEY inválida ou sem permissão. Verifique sua chave em Settings > Secrets.';
  }
  if (lower.includes('timeout') || lower.includes('aborted')) {
    return 'A requisição para a IA demorou além do esperado. Tente novamente em instantes.';
  }
  return msg || 'Erro inesperado ao consultar a IA.';
}

type InteractionCreatePayload = Parameters<GoogleGenAI['interactions']['create']>[0];
type InteractionRequestOpts = Parameters<GoogleGenAI['interactions']['create']>[1] & {
  retries?: { strategy: 'none' };
};

export async function createInteractionWithFallback(
  ai: GoogleGenAI,
  payload: Omit<InteractionCreatePayload, 'model' | 'generation_config' | 'stream'>,
  timeoutMs = 55000,
  options?: {
    maxOutputTokens?: number;
    hydrogenTimeoutMs?: number;
    thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
  },
) {
  const maxOutputTokens = options?.maxOutputTokens ?? 8192;
  const hydrogenTimeoutMs = options?.hydrogenTimeoutMs ?? Math.min(timeoutMs, 35000);
  const thinkingLevel = options?.thinkingLevel ?? 'low';
  const hydrogenThinking = thinkingLevel === 'minimal' ? 'low' : thinkingLevel;
  const useLiteDirectly = Date.now() < hydrogenCooldownUntil;
  if (!useLiteDirectly) {
    try {
      return await ai.interactions.create(
        {
          ...(payload as Record<string, unknown>),
          model: 'gemini-4-hydrogen',
          generation_config: { thinking_level: hydrogenThinking, max_output_tokens: maxOutputTokens },
          stream: false,
        } as Extract<InteractionCreatePayload, { stream?: false }>,
        { timeout: hydrogenTimeoutMs, retries: { strategy: 'none' } } as InteractionRequestOpts,
      );
    } catch (err) {
      if (!shouldFallbackFromHydrogen(err)) {
        throw new Error(formatFriendlyGeminiError(err));
      }
      hydrogenCooldownUntil = Date.now() + 5 * 60 * 1000;
    }
  }

  try {
    return await ai.interactions.create(
      {
        ...(payload as Record<string, unknown>),
        model: 'gemini-3.5-flash-lite',
        generation_config: { thinking_level: 'minimal', max_output_tokens: maxOutputTokens },
        stream: false,
      } as Extract<InteractionCreatePayload, { stream?: false }>,
      { timeout: timeoutMs, retries: { strategy: 'none' } } as InteractionRequestOpts,
    );
  } catch (err) {
    throw new Error(formatFriendlyGeminiError(err));
  }
}

function buildCatalogGuide(): string {
  return NODE_CATALOG.map(
    (c) => `- ${c.type} (category: ${c.category}): ${c.label} — ${c.shortDesc}`,
  ).join('\n');
}

export interface AiArchitectBuildResult {
  summary: string;
  stats: {
    originalNodesCount: number;
    optimizedNodesCount: number;
    zonesCount: number;
    rulesPreservedCount: number;
  };
  funnelPayload: {
    id?: string;
    name: string;
    description: string;
    category: Funnel['category'];
    mode: Funnel['mode'];
    status: Funnel['status'];
    zones: FunnelZone[];
    nodes: FunnelNode[];
    edges: FunnelEdge[];
    documents: FunnelDocumentRecord[];
  };
}

interface RawArchitectNode {
  id: string;
  type: string;
  label: string;
  subtitle?: string;
  phase?: string;
  visitors?: number;
  conversionRate?: number;
  cost?: number;
  revenue?: number;
  avgTicket?: number;
  exactMessage?: string;
  customerCondition?: string;
  owner?: string;
  window24hActive?: boolean;
  followUpDeadlineHours?: number;
  nextStep?: string;
  criteria?: string;
  qaGate?: string;
  thinker?: string;
  example?: string;
  checklist?: string[];
  delayHours?: number;
  webhookEndpoint?: string;
  conditionExpr?: string;
  callDurationMin?: number;
  showRate?: number;
  nodeSpec?: Record<string, string | number | boolean>;
}

interface RawArchitectEdge {
  source: string;
  target: string;
  label?: string;
  conversionRate?: number;
  volume?: number;
  edgeKind?: 'default' | 'positive' | 'negative' | 'recovery';
}

interface RawArchitectOutput {
  name: string;
  description: string;
  category: 'trafego' | 'disparo' | 'lancamento' | 'perpetuo' | 'high_ticket' | 'ecommerce';
  mode: 'live' | 'simulate';
  summary: string;
  phases: Array<{
    id: string;
    label: string;
    color: 'slate' | 'blue' | 'emerald' | 'amber' | 'indigo';
  }>;
  nodes: RawArchitectNode[];
  edges: RawArchitectEdge[];
}

export interface BrandAiContextInput {
  companyName?: string;
  brandName: string;
  positioning?: string;
  toneOfVoice?: string;
  products: Array<{
    id: string;
    name: string;
    role: string;
    avgTicket: number;
    platform?: string;
  }>;
  playbooks: Array<{
    title: string;
    category: string;
    content: string;
  }>;
}

export function formatBrandContextPrompt(ctx?: BrandAiContextInput): string {
  if (!ctx) return '';
  const productLines =
    ctx.products.length > 0
      ? ctx.products
          .map(
            (p) =>
              `- [${p.id}] ${p.name} (papel: ${p.role} | ticket: R$ ${p.avgTicket}${p.platform ? ` | ${p.platform}` : ''})`,
          )
          .join('\n')
      : '- Nenhum produto cadastrado ainda';
  const playbookLines =
    ctx.playbooks.length > 0
      ? ctx.playbooks
          .map((pb) => `- [${pb.category}] ${pb.title}: ${pb.content}`)
          .join('\n')
      : '- Sem playbooks globais cadastrados';

  return `
CONTEXTO DA EMPRESA & MARCA:
- Empresa: ${ctx.companyName || 'N/A'} | Marca: ${ctx.brandName}
${ctx.positioning ? `- Posicionamento: ${ctx.positioning}` : ''}
${ctx.toneOfVoice ? `- Tom de voz: ${ctx.toneOfVoice}` : ''}

ESCADA DE PRODUTOS REAIS DA MARCA (use estes produtos e tickets exatos nas etapas de oferta, checkout, bump, upsell, downsell e venda):
${productLines}

PLAYBOOKS & REGRAS GLOBAIS DA MARCA (obedeça em todos os funis desta marca):
${playbookLines}
`;
}

export async function buildOrOptimizeFunnelWithAi(input: {
  mode: 'optimize_json' | 'from_doc';
  rawInput: string;
  funnelName?: string;
  brandContext?: BrandAiContextInput;
  detailLevel?: 'standard' | 'deep';
}): Promise<AiArchitectBuildResult> {
  const isDeep = input.detailLevel === 'deep';
  const ai = getAiClient();
  const trimmed = input.rawInput.trim();
  if (!trimmed) {
    throw new Error('Cole um JSON ou texto/documento para a IA estruturar o funil.');
  }

  let originalNodesCount = 0;
  if (input.mode === 'optimize_json') {
    try {
      const parsed = JSON.parse(trimmed) as { nodes?: unknown[] };
      if (Array.isArray(parsed?.nodes)) {
        originalNodesCount = parsed.nodes.length;
      }
    } catch {
      // Fall through cleanly — AI can still interpret messy JSON-like text
    }
  }

  const catalogGuide = buildCatalogGuide();

  const systemInstruction = `Você é o Arquiteto Especialista do VektorFunnel.
Seu trabalho é transformar documentos de operação, playbooks ou JSONs brutos em funis visuais EXTREMAMENTE CLAROS, limpos, sem poluição visual e sem perder nenhuma regra importante.

REGRAS DE OURO DE ARQUITETURA VISUAL:
1. NUNCA abuse de "condition_if" (card roxo Sim/Não) nem de "form_submit" para etapas operacionais.
2. Escolha SEMPRE o tipo semântico exato do catálogo abaixo:
${catalogGuide}
${
  isDeep
    ? `3. MODO ARQUITETURA ENTERPRISE (SEM LIMITE ARTIFICIAL DE CARDS, FASES OU SETAS):
   - NUNCA comprima entidades explícitas pedidas pelo usuário em 1 único card genérico (se pediu 4 BMs, 8 WABAs, 8 chips/números, múltiplos templates, canais ou rotas de failover, crie UM card dedicado para cada um!).
   - USE OS CARDS OFICIAIS DE INFRAESTRUTURA META / WHATSAPP API (NÃO use "auto_action", "auto_wait", "auto_condition", "crm_tag" ou "webhook_out" como substituto preguiçoso!):
     * "meta_bm_vault" para BM Matriz / Cofre (nunca dispara, CNPJ, admins c/ 2FA)
     * "meta_bm_operational" para BM Operacional / Reserva Quente / Reserva Fria
     * "meta_waba_account" para cada WABA (cartão/billing, limite diário, status, BM vinculada)
     * "meta_wa_chip" para cada Número / Chip WhatsApp API (qualityRating: Verde/Amarelo/Vermelho, tierLimit: 250/1K/10K/100K/Ilimitado, chipRole, phoneMask, wabaRef, throttlePct)
     * "meta_hsm_template" para cada Template HSM (templateName, templateCategory: Utility/Marketing/Authentication, version: A/B/C, approvalStatus)
     * "meta_health_monitor" para Semáforo de Saúde (greenRule, yellowRule, redRule, maxSpamPct)
     * "meta_failover_router" para Roteador / Failover sem duplicar fila (triggerEvent, sourcePool, targetBackup, idempotency)
     * "meta_error_triage" para Triagem de Erros Meta API (131026, 131048, 131056, 130429, billing)
     * "meta_warmup_ramp" para Esteira de Aquecimento / Rampa de Tier
     * "meta_quarantine_appeal" para Quarentena & Contestação Meta
   - Use também os demais cards oficiais do catálogo estendido quando aplicável ("data_enrichment", "lgpd_consent", "suppression_list", "frequency_cap", "business_hours_gate", "flow_loop_retry", "create_team_task", "dunning_retry", "social_seller_qualify", etc.).
   - PREENCHA "nodeSpec" em cada card estendido com as propriedades reais correspondentes!
   - Modele trilhas PARALELAS de verdade (governança/infra, pool de ativos, failover cruzado entre chips conforme qualidade, execução em ondas, recuperação, opt-out global e quarentena).
   - Além de criar os nós separados, preencha "criteria", "qaGate" e "checklist" em cada card com as regras técnicas reais.
4. FASES (phases):
   - Organize em quantas fases claras da esquerda para a direita a operação exigir (ex.: 4 a 10 fases; cores: slate, indigo, blue, emerald, amber).
   - Cada nó DEVE informar "phase" igual ao "label" exato de uma das fases declaradas.
5. SETAS (edges):
   - Crie todas as conexões de fluxo principal, balanceamento, failover cruzado entre chips/WABAs e retorno, sem teto artificial.
   - Sempre defina "edgeKind": "positive" (verde: ativo/avançou/respondeu/comprou), "negative" (vermelho tracejado: falha/ban/opt-out/quarentena/perda) ou "recovery" (âmbar: failover/stand-by/throttle/follow-up/reaquecimento).`
    : `3. Como manter o mapa limpo (8 a 20 cards no máximo, salvo se o usuário listar explicitamente mais ativos):
   - Use "audience_segment" para base/lista/filtro de entrada.
   - Use "whatsapp_blast" para disparo inicial e "whatsapp_flow" para mensagens/entregas 1:1.
   - Use "wa_read" (leu), "wa_link_click" (clicou), "wa_reply" (respondeu/qualificou), "wa_no_reply" (silêncio/timeout/janela 24h expirada).
   - Use "voice_drop" para áudios recebidos/enviados.
   - Use "wait_delay" para esperas/travas de follow-up (ex: 24h).
   - Use "proposal" para envio de proposta ou apresentação de preço.
   - Use "sdr_call" / "closer_meeting" para ligações/calls.
   - Use "assisted_sale" / "purchase" / "contract_won" para vendas e fechamentos.
   - Use "opt_out" / "delivery_failed" / "lead_lost" para bloqueios, recusas e encerrados.
   - Use os cards oficiais "meta_bm_vault", "meta_bm_operational", "meta_waba_account", "meta_wa_chip", "meta_hsm_template", "meta_health_monitor", "meta_failover_router", "meta_error_triage", "meta_warmup_ramp", "meta_quarantine_appeal" sempre que o assunto for infraestrutura/contingência Meta (preenchendo "nodeSpec").
   - Use "crm_tag" apenas para tags de CRM reais, nunca como card genérico de infraestrutura.
4. PRESERVE 100% DAS REGRAS:
   - Regras de QA, critérios de checagem interna, listas de exceção, exemplos reais e responsáveis devem ir para "criteria", "qaGate", "thinker", "example" e "checklist" (dentro do card correspondente!).
5. FASES (phases):
   - Organize tudo em fases horizontais claras da esquerda para a direita (cores: emerald, blue, indigo, amber, slate).
   - Cada nó DEVE informar "phase" igual ao "label" de uma das fases declaradas.
6. SETAS (edges):
   - Crie apenas conexões limpas e reais, sem teia de aranha desnecessária.
   - Sempre defina "edgeKind": "positive" (verde: avançou/respondeu/comprou), "negative" (vermelho tracejado: recusou/bloqueou/venceu/encerrou) ou "recovery" (âmbar: áudio/follow-up/objeção/CRM retorno).`
}
7. Responda APENAS em Português (Brasil) com JSON válido.`;

  const brandPromptBlock = formatBrandContextPrompt(input.brandContext);
  const prompt = `${
    input.mode === 'optimize_json'
      ? 'Otimize e reorganize o JSON bruto abaixo usando os cards inteligentes do VektorFunnel, agrupando regras operacionais dentro de criteria/qaGate/checklist de cada card e criando fases limpas.'
      : 'Leia o documento/playbook abaixo e construa o funil visual completo no VektorFunnel com fases claras, cards inteligentes e todas as regras operacionais preservadas em cada card.'
  }
${input.funnelName ? `Nome preferido do funil: ${input.funnelName}` : ''}
${brandPromptBlock}

ENTRADA DO USUÁRIO:
${trimmed.slice(0, 120000)}`;

  const interaction = await createInteractionWithFallback(
    ai,
    {
      input: prompt,
      system_instruction: systemInstruction,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            description: { type: 'string' },
            category: {
              type: 'string',
              enum: ['trafego', 'disparo', 'lancamento', 'perpetuo', 'high_ticket', 'ecommerce'],
            },
            mode: { type: 'string', enum: ['live', 'simulate'] },
            summary: { type: 'string' },
            phases: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  label: { type: 'string' },
                  color: { type: 'string', enum: ['slate', 'blue', 'emerald', 'amber', 'indigo'] },
                },
                required: ['id', 'label', 'color'],
              },
            },
            nodes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  type: { type: 'string' },
                  label: { type: 'string' },
                  subtitle: { type: 'string' },
                  phase: { type: 'string' },
                  visitors: { type: 'number' },
                  conversionRate: { type: 'number' },
                  cost: { type: 'number' },
                  revenue: { type: 'number' },
                  avgTicket: { type: 'number' },
                  exactMessage: { type: 'string' },
                  customerCondition: { type: 'string' },
                  owner: { type: 'string' },
                  window24hActive: { type: 'boolean' },
                  followUpDeadlineHours: { type: 'number' },
                  nextStep: { type: 'string' },
                  criteria: { type: 'string' },
                  qaGate: { type: 'string' },
                  thinker: { type: 'string' },
                  example: { type: 'string' },
                  checklist: { type: 'array', items: { type: 'string' } },
                  delayHours: { type: 'number' },
                  webhookEndpoint: { type: 'string' },
                  conditionExpr: { type: 'string' },
                  callDurationMin: { type: 'number' },
                  showRate: { type: 'number' },
                  nodeSpec: {
                    type: 'object',
                    description: 'Campos específicos do card estendido (ex: qualityRating, tierLimit, phoneMask, wabaRef, chipRole, parentBm, billingCard, dailyLimit, templateName, templateCategory, version, approvalStatus, role, cnpj, adminsCount, status, triggerEvent, targetBackup, errorCodes, rampStage, assetRef, ticketCode).',
                  },
                },
                required: ['id', 'type', 'label', 'phase'],
              },
            },
            edges: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  source: { type: 'string' },
                  target: { type: 'string' },
                  label: { type: 'string' },
                  conversionRate: { type: 'number' },
                  volume: { type: 'number' },
                  edgeKind: { type: 'string', enum: ['default', 'positive', 'negative', 'recovery'] },
                },
                required: ['source', 'target'],
              },
            },
          },
          required: ['name', 'description', 'category', 'mode', 'summary', 'phases', 'nodes', 'edges'],
        },
      },
    },
    isDeep ? 110000 : 65000,
    isDeep
      ? { maxOutputTokens: 32768, hydrogenTimeoutMs: 75000 }
      : { maxOutputTokens: 8192, hydrogenTimeoutMs: 35000 },
  );

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('A IA não retornou um funil estruturado.');
  }

  const output = JSON.parse(rawText) as RawArchitectOutput;
  const catalogMap = new Map(NODE_CATALOG.map((c) => [c.type, c]));

  let rulesPreservedCount = 0;
  const normalizedNodes: FunnelNode[] = (output.nodes ?? []).map((n, idx) => {
    const resolvedType: NodeTypeId = catalogMap.has(n.type as NodeTypeId)
      ? (n.type as NodeTypeId)
      : 'whatsapp_flow';
    const cat = catalogMap.get(resolvedType)!;

    const hasOps = Boolean(
      n.phase || n.criteria || n.qaGate || n.thinker || n.example || (n.checklist && n.checklist.length > 0),
    );
    if (hasOps) rulesPreservedCount++;

    const hasWa = Boolean(
      n.exactMessage || n.customerCondition || n.owner || n.nextStep || cat.isWhatsApp,
    );

    const hasTheme = Boolean(
      n.delayHours !== undefined ||
        n.webhookEndpoint ||
        n.conditionExpr ||
        n.callDurationMin !== undefined ||
        n.showRate !== undefined,
    );

    const visitors = Number(n.visitors ?? 0) || 0;
    const convRate = Number(n.conversionRate ?? cat.defaultConversionRate ?? 0) || 0;

    const brandProducts = input.brandContext?.products ?? [];
    const labelLower = `${n.label ?? ''} ${n.subtitle ?? ''}`.toLowerCase();
    const matchedBrandProduct = brandProducts.find(
      (bp) =>
        labelLower.includes(bp.name.toLowerCase()) ||
        (n.avgTicket !== undefined && Number(n.avgTicket) === bp.avgTicket && bp.avgTicket > 0),
    );

    return {
      id: (n.id || `n-${idx + 1}`).trim(),
      type: resolvedType,
      category: cat.category,
      label: (n.label || cat.label).trim(),
      subtitle: n.subtitle,
      x: 0,
      y: 0,
      externalSource: input.mode === 'optimize_json' ? 'ai_json_optimizer' : 'ai_doc_architect',
      productId: matchedBrandProduct?.id,
      metrics: {
        visitors,
        conversions: Math.round((visitors * convRate) / 100),
        conversionRate: convRate,
        cost: Number(n.cost ?? 0) || 0,
        revenue: Number(n.revenue ?? 0) || 0,
        avgTicket: n.avgTicket ?? matchedBrandProduct?.avgTicket,
      },
      whatsappConfig: hasWa
        ? {
            exactMessage: n.exactMessage ?? '',
            customerCondition: n.customerCondition ?? '',
            owner: n.owner ?? 'Equipe Comercial',
            window24hActive: n.window24hActive !== false,
            followUpDeadlineHours: Number(n.followUpDeadlineHours ?? 2) || 0,
            nextStep: n.nextStep ?? '',
          }
        : undefined,
      themeConfig: hasTheme
        ? {
            delayHours: n.delayHours,
            webhookEndpoint: n.webhookEndpoint,
            conditionExpr: n.conditionExpr,
            callDurationMin: n.callDurationMin,
            showRate: n.showRate,
          }
        : undefined,
      nodeSpec: sanitizeNodeSpec(n.nodeSpec),
      opsRules: hasOps
        ? {
            phase: n.phase,
            criteria: n.criteria,
            qaGate: n.qaGate,
            thinker: n.thinker,
            example: n.example,
            checklist: Array.isArray(n.checklist) ? n.checklist : undefined,
          }
        : undefined,
    };
  });

  const nodeMap = new Map(normalizedNodes.map((n) => [n.id, n]));
  const normalizedEdges: FunnelEdge[] = (output.edges ?? [])
    .filter((e) => nodeMap.has(e.source) && nodeMap.has(e.target) && e.source !== e.target)
    .map((e, idx) => {
      const src = nodeMap.get(e.source)!;
      const dst = nodeMap.get(e.target)!;
      return {
        id: `e-${idx + 1}`,
        source: e.source,
        target: e.target,
        label: e.label,
        conversionRate: Number(e.conversionRate ?? src.metrics.conversionRate ?? 25) || 0,
        volume: Number(e.volume ?? dst.metrics.visitors ?? 0) || 0,
        edgeKind: e.edgeKind ?? inferEdgeKind(src.type, dst.type),
      };
    });

  // Group nodes into clean phase-ordered layout
  const seedZones: FunnelZone[] = (output.phases ?? []).map((ph, idx) => ({
    id: ph.id || `zn-${idx + 1}`,
    label: ph.label,
    color: ph.color,
    x: idx * 450 + 40,
    y: 80,
    width: 400,
    height: 600,
  }));

  const layoutResult = autoLayoutWithZones(normalizedNodes, normalizedEdges, seedZones, true);
  const now = new Date().toISOString();

  const initialDoc: FunnelDocumentRecord = {
    id: `doc-${crypto.randomBytes(4).toString('hex')}`,
    title:
      input.mode === 'optimize_json'
        ? 'JSON Original Otimizado com IA'
        : input.funnelName || output.name || 'Documento Base do Funil',
    kind: input.mode === 'optimize_json' ? 'json' : 'doc',
    content: trimmed.slice(0, 40000),
    summary: output.summary,
    appliedChanges: [
      `${layoutResult.nodes.length} cards inteligentes criados`,
      `${layoutResult.zones.length} fases organizadas`,
      `${rulesPreservedCount} blocos com regras/QA preservadas`,
    ],
    createdAt: now,
  };

  return {
    summary: output.summary,
    stats: {
      originalNodesCount: originalNodesCount || layoutResult.nodes.length,
      optimizedNodesCount: layoutResult.nodes.length,
      zonesCount: layoutResult.zones.length,
      rulesPreservedCount,
    },
    funnelPayload: {
      name: input.funnelName?.trim() || output.name || 'Funil Estruturado com IA',
      description: output.description || output.summary,
      category: output.category || 'disparo',
      mode: output.mode || 'live',
      status: 'ativo',
      zones: layoutResult.zones,
      nodes: layoutResult.nodes,
      edges: normalizedEdges,
      documents: [initialDoc],
    },
  };
}

export interface FunnelAiPatch {
  explanation: string;
  docSummary: string;
  addZones?: Array<{
    id: string;
    label: string;
    color: 'slate' | 'blue' | 'emerald' | 'amber' | 'indigo';
  }>;
  addNodes?: Array<{
    id: string;
    type: string;
    label: string;
    subtitle?: string;
    phase?: string;
    connectFromNodeId?: string;
    connectToNodeId?: string;
    edgeLabel?: string;
    edgeKind?: EdgeKind;
    edgeConversionRate?: number;
    visitors?: number;
    conversionRate?: number;
    avgTicket?: number;
    exactMessage?: string;
    customerCondition?: string;
    owner?: string;
    nextStep?: string;
    criteria?: string;
    qaGate?: string;
    checklist?: string[];
  }>;
  updateNodes?: Array<{
    nodeId: string;
    label?: string;
    subtitle?: string;
    type?: string;
    visitors?: number;
    conversionRate?: number;
    avgTicket?: number;
    exactMessage?: string;
    customerCondition?: string;
    owner?: string;
    nextStep?: string;
    criteria?: string;
    qaGate?: string;
    checklistAppend?: string[];
  }>;
  addEdges?: Array<{
    source: string;
    target: string;
    label?: string;
    conversionRate?: number;
    volume?: number;
    edgeKind?: EdgeKind;
  }>;
  updateEdges?: Array<{
    edgeId: string;
    label?: string;
    conversionRate?: number;
    volume?: number;
    edgeKind?: EdgeKind;
  }>;
}

/**
 * Deterministically applies a surgical AI patch to an existing funnel without breaking
 * existing node coordinates or adjusted cards. Exported so both runtime and unit tests share exact behavior.
 */
export function applyAiPatchToFunnel(
  funnel: Funnel,
  patch: FunnelAiPatch,
  docTitle: string,
  docContent: string,
): { funnel: Funnel; appliedChanges: string[] } {
  const catalogMap = new Map(NODE_CATALOG.map((c) => [c.type, c]));
  const nextNodes: FunnelNode[] = JSON.parse(JSON.stringify(funnel.nodes));
  const nextEdges: FunnelEdge[] = JSON.parse(JSON.stringify(funnel.edges));
  const nextZones: FunnelZone[] = JSON.parse(JSON.stringify(funnel.zones ?? []));
  const appliedChanges: string[] = [];

  for (const nz of patch.addZones ?? []) {
    if (nextZones.some((z) => z.label.toLowerCase() === nz.label.toLowerCase())) continue;
    const maxRight =
      nextZones.length > 0
        ? Math.max(...nextZones.map((z) => z.x + z.width))
        : nextNodes.length > 0
          ? Math.max(...nextNodes.map((n) => n.x + getNodeDefaultDimensions(n).width))
          : 40;
    nextZones.push({
      id: nz.id || `zn-${Date.now().toString(36)}`,
      label: nz.label,
      color: nz.color || 'blue',
      x: maxRight + 32,
      y: nextZones[0]?.y ?? 80,
      width: 420,
      height: nextZones[0]?.height ?? 780,
    });
    appliedChanges.push(`+ Fase "${nz.label}"`);
  }

  for (const un of patch.updateNodes ?? []) {
    const target = nextNodes.find((n) => n.id === un.nodeId);
    if (!target) continue;

    if (un.label) target.label = un.label;
    if (un.subtitle !== undefined) target.subtitle = un.subtitle;
    if (un.type && catalogMap.has(un.type as NodeTypeId)) {
      const nextCat = catalogMap.get(un.type as NodeTypeId)!;
      target.type = nextCat.type;
      target.category = nextCat.category;
    }
    if (un.visitors !== undefined) target.metrics.visitors = Number(un.visitors) || 0;
    if (un.conversionRate !== undefined) target.metrics.conversionRate = Number(un.conversionRate) || 0;
    if (un.avgTicket !== undefined) target.metrics.avgTicket = Number(un.avgTicket) || 0;

    if (un.exactMessage || un.customerCondition || un.owner || un.nextStep) {
      target.whatsappConfig = {
        exactMessage: un.exactMessage ?? target.whatsappConfig?.exactMessage ?? '',
        customerCondition: un.customerCondition ?? target.whatsappConfig?.customerCondition ?? '',
        owner: un.owner ?? target.whatsappConfig?.owner ?? 'Equipe Comercial',
        window24hActive: target.whatsappConfig?.window24hActive ?? true,
        followUpDeadlineHours: target.whatsappConfig?.followUpDeadlineHours ?? 2,
        nextStep: un.nextStep ?? target.whatsappConfig?.nextStep ?? '',
      };
    }

    if (un.criteria || un.qaGate || (un.checklistAppend && un.checklistAppend.length > 0)) {
      const prevOps: NodeOpsRules = target.opsRules ?? {};
      const mergedChecklist = Array.from(
        new Set([...(prevOps.checklist ?? []), ...(un.checklistAppend ?? [])]),
      );
      target.opsRules = {
        ...prevOps,
        criteria: un.criteria ?? prevOps.criteria,
        qaGate: un.qaGate ?? prevOps.qaGate,
        checklist: mergedChecklist.length > 0 ? mergedChecklist : prevOps.checklist,
      };
    }

    appliedChanges.push(`~ Atualizou card "${target.label}"`);
  }

  const createdIdMap = new Map<string, string>();
  for (const [idx, an] of (patch.addNodes ?? []).entries()) {
    const resolvedType: NodeTypeId = catalogMap.has(an.type as NodeTypeId)
      ? (an.type as NodeTypeId)
      : 'whatsapp_flow';
    const cat = catalogMap.get(resolvedType)!;
    const baseId = an.id?.trim() || `n-doc-${Date.now().toString(36)}-${idx}`;
    const finalId = nextNodes.some((n) => n.id === baseId)
      ? `${baseId}-${crypto.randomBytes(2).toString('hex')}`
      : baseId;
    if (an.id) createdIdMap.set(an.id, finalId);

    const anchorNode = resolveNodeRef(nextNodes, an.connectFromNodeId, createdIdMap);
    const pendingTargetNode = resolveNodeRef(nextNodes, an.connectToNodeId, createdIdMap);
    const resolvedEdgeKind =
      an.edgeKind ??
      (anchorNode ? inferEdgeKind(anchorNode.type, resolvedType) : undefined);

    const pos = findNonOverlappingNodePosition(
      nextNodes,
      { type: resolvedType, category: cat.category },
      {
        anchorNode,
        targetNode: pendingTargetNode,
        edgeKind: resolvedEdgeKind,
        phase: an.phase,
        zones: nextZones,
      },
    );

    const newNode: FunnelNode = {
      id: finalId,
      type: resolvedType,
      category: cat.category,
      label: an.label,
      subtitle: an.subtitle,
      x: pos.x,
      y: pos.y,
      externalSource: 'ai_library_patch',
      metrics: {
        visitors: Number(an.visitors ?? 0) || 0,
        conversions: 0,
        conversionRate: Number(an.conversionRate ?? cat.defaultConversionRate ?? 25) || 0,
        cost: 0,
        revenue: 0,
        avgTicket: an.avgTicket,
      },
      whatsappConfig:
        an.exactMessage || an.customerCondition || an.owner || an.nextStep || cat.isWhatsApp
          ? {
              exactMessage: an.exactMessage ?? '',
              customerCondition: an.customerCondition ?? '',
              owner: an.owner ?? 'Equipe Comercial',
              window24hActive: true,
              followUpDeadlineHours: 2,
              nextStep: an.nextStep ?? '',
            }
          : undefined,
      opsRules:
        an.phase || an.criteria || an.qaGate || (an.checklist && an.checklist.length > 0)
          ? {
              phase: an.phase,
              criteria: an.criteria,
              qaGate: an.qaGate,
              checklist: an.checklist,
            }
          : undefined,
    };

    nextNodes.push(newNode);
    appliedChanges.push(`+ Novo card "${newNode.label}"`);

    if (anchorNode) {
      const alreadyIn = nextEdges.some((e) => e.source === anchorNode.id && e.target === newNode.id);
      if (!alreadyIn) {
        nextEdges.push({
          id: `e-doc-${crypto.randomBytes(3).toString('hex')}`,
          source: anchorNode.id,
          target: newNode.id,
          label: an.edgeLabel ?? 'Encaixe doc',
          conversionRate: Number(an.edgeConversionRate ?? an.conversionRate ?? 30) || 0,
          volume: newNode.metrics.visitors,
          edgeKind: an.edgeKind ?? inferEdgeKind(anchorNode.type, newNode.type),
        });
      }
    }

    if (pendingTargetNode && pendingTargetNode.id !== newNode.id) {
      const alreadyOut = nextEdges.some(
        (e) => e.source === newNode.id && e.target === pendingTargetNode.id,
      );
      if (!alreadyOut) {
        nextEdges.push({
          id: `e-doc-${crypto.randomBytes(3).toString('hex')}`,
          source: newNode.id,
          target: pendingTargetNode.id,
          label: 'Avança',
          conversionRate: 30,
          volume: pendingTargetNode.metrics.visitors,
          edgeKind: inferEdgeKind(newNode.type, pendingTargetNode.type),
        });
      }
    }
  }

  for (const ae of patch.addEdges ?? []) {
    const src = resolveNodeRef(nextNodes, ae.source, createdIdMap);
    const dst = resolveNodeRef(nextNodes, ae.target, createdIdMap);
    if (!src || !dst || src.id === dst.id) continue;
    const already = nextEdges.some((e) => e.source === src.id && e.target === dst.id);
    if (already) continue;
    nextEdges.push({
      id: `e-doc-${crypto.randomBytes(3).toString('hex')}`,
      source: src.id,
      target: dst.id,
      label: ae.label,
      conversionRate: Number(ae.conversionRate ?? 25) || 0,
      volume: Number(ae.volume ?? dst.metrics.visitors ?? 0) || 0,
      edgeKind: ae.edgeKind ?? inferEdgeKind(src.type, dst.type),
    });
    appliedChanges.push(`+ Conexão "${src.label}" -> "${dst.label}"`);
  }

  for (const ue of patch.updateEdges ?? []) {
    const edge = nextEdges.find((e) => e.id === ue.edgeId);
    if (!edge) continue;
    if (ue.label !== undefined) edge.label = ue.label;
    if (ue.conversionRate !== undefined) edge.conversionRate = Number(ue.conversionRate) || 0;
    if (ue.volume !== undefined) edge.volume = Number(ue.volume) || 0;
    if (ue.edgeKind) edge.edgeKind = ue.edgeKind;
    appliedChanges.push(`~ Atualizou seta "${edge.label || edge.id}"`);
  }

  const fittedZones = expandZonesToFitNodes(nextNodes, nextZones);
  const now = new Date().toISOString();
  const docEntry: FunnelDocumentRecord = {
    id: `doc-${crypto.randomBytes(4).toString('hex')}`,
    title: docTitle.trim() || `Documento ${(funnel.documents?.length ?? 0) + 1}`,
    kind: 'doc',
    content: docContent.slice(0, 40000),
    summary: patch.docSummary || patch.explanation,
    appliedChanges,
    createdAt: now,
  };

  return {
    appliedChanges,
    funnel: {
      ...funnel,
      zones: fittedZones,
      nodes: nextNodes,
      edges: nextEdges,
      documents: [docEntry, ...(funnel.documents ?? [])].slice(0, 50),
      updatedAt: now,
    },
  };
}

export async function generateAiPatchFromDoc(input: {
  funnel: Funnel;
  docTitle: string;
  docContent: string;
  brandContext?: BrandAiContextInput;
}): Promise<{
  patch: FunnelAiPatch;
  previewFunnel: Funnel;
  appliedChanges: string[];
}> {
  const ai = getAiClient();
  const trimmedDoc = input.docContent.trim();
  if (!trimmedDoc) {
    throw new Error('Cole o texto ou documento que deseja encaixar no funil.');
  }

  const catalogGuide = buildCatalogGuide();
  const currentGraphSummary = {
    name: input.funnel.name,
    zones: input.funnel.zones ?? [],
    nodes: input.funnel.nodes.map((n) => ({
      id: n.id,
      type: n.type,
      label: n.label,
      subtitle: n.subtitle,
      visitors: n.metrics.visitors,
      conversionRate: n.metrics.conversionRate,
      owner: n.whatsappConfig?.owner,
      criteria: n.opsRules?.criteria,
      qaGate: n.opsRules?.qaGate,
    })),
    edges: input.funnel.edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.label,
      conversionRate: e.conversionRate,
      edgeKind: e.edgeKind,
    })),
    savedDocsSummary: (input.funnel.documents ?? []).slice(0, 10).map((d) => ({
      title: d.title,
      summary: d.summary,
    })),
  };

  const systemInstruction = `Você é o Arquiteto da Biblioteca Viva do VektorFunnel.
O usuário já tem um funil construído e acabou de enviar um NOVO documento/regra/atualização.
Seu trabalho é propor um ENCAIXE CIRÚRGICO (patch incremental) — NUNCA destrua o funil inteiro!
- Atualize nós existentes (updateNodes) quando o documento trouxer novas regras, textos, donos, números ou critérios de QA para uma etapa que já existe (coloque regras/QA em criteria, qaGate ou checklistAppend!).
- Só adicione novos nós (addNodes) se houver uma etapa realmente nova, escolhendo o tipo exato do catálogo abaixo e conectando via connectFromNodeId (usando IDs reais do funil atual!).
Catálogo disponível:
${catalogGuide}

Responda apenas em Português (Brasil) com JSON válido.`;

  const brandPromptBlock = formatBrandContextPrompt(input.brandContext);
  const prompt = `FUNIL ATUAL + BIBLIOTECA JÁ SALVA:
${JSON.stringify(currentGraphSummary, null, 2)}
${brandPromptBlock}

NOVO DOCUMENTO (${input.docTitle || 'Sem título'}):
${trimmedDoc.slice(0, 45000)}`;

  const interaction = await createInteractionWithFallback(
    ai,
    {
      input: prompt,
      system_instruction: systemInstruction,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            explanation: { type: 'string' },
            docSummary: { type: 'string' },
            addZones: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  label: { type: 'string' },
                  color: { type: 'string', enum: ['slate', 'blue', 'emerald', 'amber', 'indigo'] },
                },
                required: ['id', 'label', 'color'],
              },
            },
            addNodes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  type: { type: 'string' },
                  label: { type: 'string' },
                  subtitle: { type: 'string' },
                  phase: { type: 'string' },
                  connectFromNodeId: { type: 'string' },
                  connectToNodeId: { type: 'string' },
                  edgeLabel: { type: 'string' },
                  edgeKind: { type: 'string', enum: ['default', 'positive', 'negative', 'recovery'] },
                  edgeConversionRate: { type: 'number' },
                  visitors: { type: 'number' },
                  conversionRate: { type: 'number' },
                  avgTicket: { type: 'number' },
                  exactMessage: { type: 'string' },
                  customerCondition: { type: 'string' },
                  owner: { type: 'string' },
                  nextStep: { type: 'string' },
                  criteria: { type: 'string' },
                  qaGate: { type: 'string' },
                  checklist: { type: 'array', items: { type: 'string' } },
                },
                required: ['id', 'type', 'label'],
              },
            },
            updateNodes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  nodeId: { type: 'string' },
                  label: { type: 'string' },
                  subtitle: { type: 'string' },
                  type: { type: 'string' },
                  visitors: { type: 'number' },
                  conversionRate: { type: 'number' },
                  avgTicket: { type: 'number' },
                  exactMessage: { type: 'string' },
                  customerCondition: { type: 'string' },
                  owner: { type: 'string' },
                  nextStep: { type: 'string' },
                  criteria: { type: 'string' },
                  qaGate: { type: 'string' },
                  checklistAppend: { type: 'array', items: { type: 'string' } },
                },
                required: ['nodeId'],
              },
            },
            addEdges: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  source: { type: 'string' },
                  target: { type: 'string' },
                  label: { type: 'string' },
                  conversionRate: { type: 'number' },
                  volume: { type: 'number' },
                  edgeKind: { type: 'string', enum: ['default', 'positive', 'negative', 'recovery'] },
                },
                required: ['source', 'target'],
              },
            },
            updateEdges: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  edgeId: { type: 'string' },
                  label: { type: 'string' },
                  conversionRate: { type: 'number' },
                  volume: { type: 'number' },
                  edgeKind: { type: 'string', enum: ['default', 'positive', 'negative', 'recovery'] },
                },
                required: ['edgeId'],
              },
            },
          },
          required: ['explanation', 'docSummary'],
        },
      },
    },
    60000,
  );

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('A IA não retornou plano de atualização.');
  }

  const patch = JSON.parse(rawText) as FunnelAiPatch;
  const { funnel: previewFunnel, appliedChanges } = applyAiPatchToFunnel(
    input.funnel,
    patch,
    input.docTitle,
    trimmedDoc,
  );

  return {
    patch,
    previewFunnel,
    appliedChanges,
  };
}

export interface CanvasAuditPhaseReview {
  phase: string;
  status: 'solid' | 'attention';
  why: string;
}

export interface CanvasAuditOperation {
  id: string;
  kind: 'update_node' | 'add_node' | 'update_edge' | 'add_edge' | 'add_zone';
  reason: string;
  targetNodeId?: string;
  nodeType?: string;
  label?: string;
  subtitle?: string;
  phase?: string;
  criteria?: string;
  qaGate?: string;
  checklistAppend?: string[];
  exactMessage?: string;
  owner?: string;
  nextStep?: string;
  connectFromNodeId?: string;
  connectToNodeId?: string;
  edgeId?: string;
  edgeLabel?: string;
  edgeKind?: EdgeKind;
  edgeConversionRate?: number;
  zoneColor?: FunnelZone['color'];
}

export interface CanvasAuditPlan {
  verdict: 'already_optimal' | 'improvements_recommended';
  headline: string;
  overallReason: string;
  phaseReviews: CanvasAuditPhaseReview[];
  operations: CanvasAuditOperation[];
}

export function applySingleAuditOperation(
  funnel: Funnel,
  op: CanvasAuditOperation,
  createdIdMap?: Map<string, string>,
): { funnel: Funnel; touchedNodeIds: string[]; summaryLine: string; warnings: string[] } {
  const catalogMap = new Map(NODE_CATALOG.map((c) => [c.type, c]));
  const nextNodes: FunnelNode[] = JSON.parse(JSON.stringify(funnel.nodes));
  const nextEdges: FunnelEdge[] = JSON.parse(JSON.stringify(funnel.edges));
  const nextZones: FunnelZone[] = JSON.parse(JSON.stringify(funnel.zones ?? []));
  const touchedNodeIds: string[] = [];
  const warnings: string[] = [];
  let summaryLine = op.reason;

  if (op.kind === 'add_zone' && op.label?.trim()) {
    const exists = nextZones.some((z) => z.label.toLowerCase() === op.label!.trim().toLowerCase());
    if (!exists) {
      const maxRight =
        nextZones.length > 0
          ? Math.max(...nextZones.map((z) => z.x + z.width))
          : nextNodes.length > 0
            ? Math.max(...nextNodes.map((n) => n.x + getNodeDefaultDimensions(n).width))
            : 40;
      nextZones.push({
        id: `zn-${crypto.randomBytes(3).toString('hex')}`,
        label: op.label.trim(),
        color: op.zoneColor ?? 'blue',
        x: maxRight + 32,
        y: nextZones[0]?.y ?? 80,
        width: 420,
        height: nextZones[0]?.height ?? 780,
      });
      summaryLine = `+ Fase "${op.label.trim()}" — ${op.reason}`;
    }
  } else if (op.kind === 'update_node' && op.targetNodeId) {
    const target = resolveNodeRef(nextNodes, op.targetNodeId, createdIdMap);
    if (target) {
      if (op.label?.trim()) target.label = op.label.trim();
      if (op.subtitle !== undefined) target.subtitle = op.subtitle;
      if (op.nodeType && catalogMap.has(op.nodeType as NodeTypeId)) {
        const cat = catalogMap.get(op.nodeType as NodeTypeId)!;
        target.type = cat.type;
        target.category = cat.category;
      }
      if (op.exactMessage || op.owner || op.nextStep) {
        target.whatsappConfig = {
          exactMessage: op.exactMessage ?? target.whatsappConfig?.exactMessage ?? '',
          customerCondition: target.whatsappConfig?.customerCondition ?? '',
          owner: op.owner ?? target.whatsappConfig?.owner ?? 'Equipe Comercial',
          window24hActive: target.whatsappConfig?.window24hActive ?? true,
          followUpDeadlineHours: target.whatsappConfig?.followUpDeadlineHours ?? 2,
          nextStep: op.nextStep ?? target.whatsappConfig?.nextStep ?? '',
        };
      }
      if (op.phase || op.criteria || op.qaGate || (op.checklistAppend && op.checklistAppend.length > 0)) {
        const prevOps: NodeOpsRules = target.opsRules ?? {};
        const mergedChecklist = Array.from(
          new Set([...(prevOps.checklist ?? []), ...(op.checklistAppend ?? [])]),
        );
        target.opsRules = {
          ...prevOps,
          phase: op.phase ?? prevOps.phase,
          criteria: op.criteria ?? prevOps.criteria,
          qaGate: op.qaGate ?? prevOps.qaGate,
          checklist: mergedChecklist.length > 0 ? mergedChecklist : prevOps.checklist,
        };
      }
      touchedNodeIds.push(target.id);
      summaryLine = `~ "${target.label}": ${op.reason}`;
    } else {
      warnings.push(`Card alvo "${op.targetNodeId}" não encontrado para atualização.`);
    }
  } else if (op.kind === 'add_node' && op.label?.trim()) {
    const resolvedType: NodeTypeId =
      op.nodeType && catalogMap.has(op.nodeType as NodeTypeId)
        ? (op.nodeType as NodeTypeId)
        : 'whatsapp_flow';
    const cat = catalogMap.get(resolvedType)!;
    const newId = `n-ia-${crypto.randomBytes(3).toString('hex')}`;

    const anchorNode = resolveNodeRef(nextNodes, op.connectFromNodeId, createdIdMap);
    const dstNode = resolveNodeRef(nextNodes, op.connectToNodeId, createdIdMap);
    const resolvedEdgeKind =
      op.edgeKind ??
      (anchorNode ? inferEdgeKind(anchorNode.type, resolvedType) : undefined);

    const pos = findNonOverlappingNodePosition(
      nextNodes,
      { type: resolvedType, category: cat.category },
      {
        anchorNode,
        targetNode: dstNode,
        edgeKind: resolvedEdgeKind,
        phase: op.phase,
        zones: nextZones,
      },
    );

    const newNode: FunnelNode = {
      id: newId,
      type: resolvedType,
      category: cat.category,
      label: op.label.trim(),
      subtitle: op.subtitle,
      x: pos.x,
      y: pos.y,
      externalSource: 'ai_audit_optimize',
      metrics: {
        visitors: 0,
        conversions: 0,
        conversionRate: cat.defaultConversionRate ?? 25,
        cost: 0,
        revenue: 0,
      },
      whatsappConfig:
        op.exactMessage || op.owner || op.nextStep || cat.isWhatsApp
          ? {
              exactMessage: op.exactMessage ?? '',
              customerCondition: '',
              owner: op.owner ?? 'Equipe Comercial',
              window24hActive: true,
              followUpDeadlineHours: 2,
              nextStep: op.nextStep ?? '',
            }
          : undefined,
      opsRules:
        op.phase || op.criteria || op.qaGate || (op.checklistAppend && op.checklistAppend.length > 0)
          ? {
              phase: op.phase,
              criteria: op.criteria,
              qaGate: op.qaGate,
              checklist: op.checklistAppend,
            }
          : undefined,
    };
    nextNodes.push(newNode);
    touchedNodeIds.push(newId);

    // Register op.id (and label fallback) so subsequent add_node/add_edge ops in the same plan can chain to this node
    if (createdIdMap) {
      if (op.id?.trim()) createdIdMap.set(op.id.trim(), newId);
      createdIdMap.set(newNode.label, newId);
    }

    if (anchorNode && anchorNode.id !== newId) {
      const existsIn = nextEdges.some((e) => e.source === anchorNode.id && e.target === newId);
      if (!existsIn) {
        nextEdges.push({
          id: `e-ia-${crypto.randomBytes(3).toString('hex')}`,
          source: anchorNode.id,
          target: newId,
          label: op.edgeLabel ?? 'Sugestão IA',
          conversionRate: Number(op.edgeConversionRate ?? 25) || 0,
          volume: 0,
          edgeKind: op.edgeKind ?? inferEdgeKind(anchorNode.type, newNode.type),
        });
      }
    } else if (op.connectFromNodeId) {
      warnings.push(
        `Card "${newNode.label}" criado sem seta de entrada (origem "${op.connectFromNodeId}" não encontrada).`,
      );
    } else if (!dstNode) {
      warnings.push(`Card "${newNode.label}" criado sem conexão definida.`);
    }

    if (dstNode && dstNode.id !== newId) {
      const existsOut = nextEdges.some((e) => e.source === newId && e.target === dstNode.id);
      if (!existsOut) {
        nextEdges.push({
          id: `e-ia-${crypto.randomBytes(3).toString('hex')}`,
          source: newId,
          target: dstNode.id,
          label: 'Avança',
          conversionRate: 30,
          volume: 0,
          edgeKind: inferEdgeKind(newNode.type, dstNode.type),
        });
      }
    } else if (op.connectToNodeId && !dstNode) {
      warnings.push(
        `Seta de saída de "${newNode.label}" para "${op.connectToNodeId}" não encontrada.`,
      );
    }

    summaryLine = `+ "${newNode.label}": ${op.reason}`;
  } else if (op.kind === 'update_edge' && op.edgeId) {
    const edge = nextEdges.find((e) => e.id === op.edgeId);
    if (edge) {
      if (op.edgeLabel !== undefined) edge.label = op.edgeLabel;
      if (op.edgeKind) edge.edgeKind = op.edgeKind;
      if (op.edgeConversionRate !== undefined) {
        edge.conversionRate = Math.max(0, Math.min(100, Number(op.edgeConversionRate) || 0));
      }
      touchedNodeIds.push(edge.source, edge.target);
      summaryLine = `~ Seta "${edge.label || edge.id}": ${op.reason}`;
    } else {
      warnings.push(`Seta "${op.edgeId}" não encontrada para atualização.`);
    }
  } else if (op.kind === 'add_edge' && op.connectFromNodeId && op.connectToNodeId) {
    const src = resolveNodeRef(nextNodes, op.connectFromNodeId, createdIdMap);
    const dst = resolveNodeRef(nextNodes, op.connectToNodeId, createdIdMap);
    if (src && dst && src.id !== dst.id) {
      const exists = nextEdges.some((e) => e.source === src.id && e.target === dst.id);
      if (!exists) {
        nextEdges.push({
          id: `e-ia-${crypto.randomBytes(3).toString('hex')}`,
          source: src.id,
          target: dst.id,
          label: op.edgeLabel,
          conversionRate: Number(op.edgeConversionRate ?? 25) || 0,
          volume: dst.metrics.visitors ?? 0,
          edgeKind: op.edgeKind ?? inferEdgeKind(src.type, dst.type),
        });
        touchedNodeIds.push(src.id, dst.id);
        summaryLine = `+ Seta "${src.label}" -> "${dst.label}": ${op.reason}`;
      }
    } else {
      warnings.push(
        `Seta não criada: origem "${op.connectFromNodeId}" ou destino "${op.connectToNodeId}" não encontrado.`,
      );
    }
  }

  const fittedZones = expandZonesToFitNodes(nextNodes, nextZones);

  return {
    funnel: {
      ...funnel,
      zones: fittedZones,
      nodes: nextNodes,
      edges: nextEdges,
      updatedAt: new Date().toISOString(),
    },
    touchedNodeIds,
    summaryLine,
    warnings,
  };
}

export function applyAuditOperationsToFunnel(
  funnel: Funnel,
  plan: CanvasAuditPlan,
): { funnel: Funnel; appliedSteps: string[]; touchedNodeIds: string[]; warnings: string[] } {
  let current = funnel;
  const appliedSteps: string[] = [];
  const warnings: string[] = [];
  const allTouched = new Set<string>();
  const createdIdMap = new Map<string, string>();

  if (plan.verdict === 'already_optimal' || plan.operations.length === 0) {
    return { funnel: current, appliedSteps: [], touchedNodeIds: [], warnings: [] };
  }

  for (const op of plan.operations) {
    const stepResult = applySingleAuditOperation(current, op, createdIdMap);
    current = stepResult.funnel;
    appliedSteps.push(stepResult.summaryLine);
    for (const id of stepResult.touchedNodeIds) allTouched.add(id);
    for (const w of stepResult.warnings) warnings.push(w);
  }

  current = {
    ...current,
    zones: expandZonesToFitNodes(current.nodes, current.zones ?? []),
  };

  return {
    funnel: current,
    appliedSteps,
    touchedNodeIds: Array.from(allTouched),
    warnings,
  };
}

export interface CanvasAuditStreamEvent {
  type: 'status' | 'progress' | 'plan' | 'error';
  message?: string;
  charsReceived?: number;
  plan?: CanvasAuditPlan;
}

export async function streamCanvasAuditAndOptimize(input: {
  funnel: Funnel;
  focusGoal?: string;
  childFunnels?: Funnel[];
  brandContext?: BrandAiContextInput;
  onEvent: (ev: CanvasAuditStreamEvent) => void;
}): Promise<CanvasAuditPlan> {
  const ai = getAiClient();
  const catalogGuide = buildCatalogGuide();

  const childCount = input.childFunnels?.length ?? 0;
  input.onEvent({
    type: 'status',
    message:
      childCount > 0
        ? `Lendo ${(input.funnel.zones ?? []).length} fases, ${input.funnel.nodes.length} cards, ${input.funnel.edges.length} conexões e ${childCount} subfunis...`
        : `Lendo ${(input.funnel.zones ?? []).length} fases, ${input.funnel.nodes.length} cards e ${input.funnel.edges.length} conexões...`,
  });

  const compactFunnel = {
    name: input.funnel.name,
    category: input.funnel.category,
    mode: input.funnel.mode,
    zones: (input.funnel.zones ?? []).map((z) => ({
      id: z.id,
      label: z.label,
      color: z.color,
      x: Math.round(z.x),
      y: Math.round(z.y),
    })),
    nodes: input.funnel.nodes.map((n) => ({
      id: n.id,
      type: n.type,
      label: n.label,
      subtitle: n.subtitle,
      x: Math.round(n.x),
      y: Math.round(n.y),
      visitors: n.metrics.visitors,
      conversionRate: n.metrics.conversionRate,
      revenue: n.metrics.revenue,
      cost: n.metrics.cost,
      childFunnelId: n.childFunnelId,
      owner: n.whatsappConfig?.owner,
      nextStep: n.whatsappConfig?.nextStep,
      phase: n.opsRules?.phase,
      criteria: n.opsRules?.criteria,
      qaGate: n.opsRules?.qaGate,
    })),
    edges: input.funnel.edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.label,
      conversionRate: e.conversionRate,
      edgeKind: e.edgeKind,
    })),
    childSubfunnelsSummary: (input.childFunnels ?? []).slice(0, 12).map((cf) => ({
      id: cf.id,
      name: cf.name,
      nodesCount: cf.nodes.length,
      nodeLabels: cf.nodes.slice(0, 8).map((n) => `${n.label} (${n.type})`),
    })),
  };

  const hasExplicitGoal = Boolean(input.focusGoal?.trim());

  const systemInstruction = `Você é o Arquiteto Estrategista e Auditor Prático do VektorFunnel.
Seu papel é gerar PLANOS DE AÇÃO REAIS que o dono do negócio vai APROVAR ou IGNORAR item por item antes de aplicar no Canvas.

DIRETRIZES FUNDAMENTAIS:
1. Como o usuário aprova cada alteração antes de aplicar, proponha mudanças concretas, bem estruturadas e conectadas!
2. ${hasExplicitGoal
    ? 'O usuário pediu um FOCO ESPECÍFICO. Entregue operações concretas e COMPLETAS que respondam diretamente ao pedido (incluindo cadeias de etapas conectadas quando o pedido envolver um novo fluxo, recuperação, sequência ou oferta).'
    : 'Analise profundamente os cards, conexões, taxas, responsáveis, recuperação e subfunis vinculados. Só retorne "already_optimal" com "operations": [] se literalmente não existir nenhum ajuste útil de conversão, receita, recuperação, clareza de texto, regra de QA ou organização.'}
3. REGRAS CRÍTICAS DE CONEXÃO E ENCADEAMENTO (OBRIGATÓRIO!):
   - NUNCA deixe um card "add_node" solto ou desconectado!
   - TODO "add_node" DEVE preencher "connectFromNodeId" com:
     a) um "id" REAL de um card existente em "nodes", OU
     b) o "id" exato de uma operação "add_node" ANTERIOR na lista "operations" (ex: op-1 cria "Pix Expirado" e op-2 usa connectFromNodeId: "op-1" para ligar "WhatsApp Recuperação" logo depois!).
   - Sempre ordene "operations" da esquerda para a direita (causa -> efeito), para que qualquer referência encadeada já exista quando a próxima operação for aplicada.
   - Se o novo card fechar um ciclo ou devolver o lead para uma etapa existente (ex: voltar para o Checkout ou Venda), preencha também "connectToNodeId" com o ID real da etapa de destino.
   - Sempre preencha "phase" com o label de uma fase existente (ou criada antes por "add_zone") para que o card nasça dentro da fase certa.
   - Nunca invente IDs que não existam em "nodes", "edges" ou em uma operação anterior da própria resposta.
4. Tipos de operações permitidas:
   - "add_node": adiciona uma etapa real de alto impacto (ex: "order_bump", "upsell", "downsell", "wa_no_reply", "pix_generated", "pix_expired", "opt_out", "voice_drop", "wait_delay", "proof_social", "faq_objection", etc.), SEMPRE conectada com "connectFromNodeId" e "edgeLabel" claros.
   - "update_node": melhora título, subtítulo, tipo do card, mensagem/próximo passo, dono ("owner"), critérios ("criteria"), "qaGate" ou "checklistAppend".
   - "update_edge": melhora rótulo ("edgeLabel"), "edgeKind" ("positive" / "negative" / "recovery") ou taxa estimada ("edgeConversionRate").
   - "add_edge": cria rota faltante entre dois cards existentes (ou IDs de add_node criados antes nesta mesma lista).
   - "add_zone": cria uma nova fase visual para organizar o funil.
5. Em cada operação, escreva um "reason" direto, em português claro e sem jargão técnico, explicando o impacto prático no negócio.
6. No "phaseReviews", dê um parecer honesto e objetivo de cada fase.
7. Catálogo disponível para "nodeType":
${catalogGuide}
8. Responda apenas em Português (Brasil) no JSON estruturado.`;

  const brandPromptBlock = formatBrandContextPrompt(input.brandContext);
  const prompt = `${hasExplicitGoal ? `PEDIDO DIRETO DO USUÁRIO: ${input.focusGoal!.trim()}\n\n` : ''}${brandPromptBlock ? `${brandPromptBlock}\n` : ''}PROJETO PARA AUDITORIA (MACRO + RESUMO DE SUBFUNIS):
${JSON.stringify(compactFunnel)}`;

  input.onEvent({
    type: 'status',
    message: 'Avaliando funil, subfunis e preparando plano para sua aprovação...',
  });

  const responseFormat = {
    type: 'text' as const,
    mime_type: 'application/json' as const,
    schema: {
      type: 'object',
      properties: {
        verdict: { type: 'string', enum: ['already_optimal', 'improvements_recommended'] },
        headline: { type: 'string' },
        overallReason: { type: 'string' },
        phaseReviews: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              phase: { type: 'string' },
              status: { type: 'string', enum: ['solid', 'attention'] },
              why: { type: 'string' },
            },
            required: ['phase', 'status', 'why'],
          },
        },
        operations: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              kind: {
                type: 'string',
                enum: ['update_node', 'add_node', 'update_edge', 'add_edge', 'add_zone'],
              },
              reason: { type: 'string' },
              targetNodeId: { type: 'string' },
              nodeType: { type: 'string' },
              label: { type: 'string' },
              subtitle: { type: 'string' },
              phase: { type: 'string' },
              criteria: { type: 'string' },
              qaGate: { type: 'string' },
              checklistAppend: { type: 'array', items: { type: 'string' } },
              exactMessage: { type: 'string' },
              owner: { type: 'string' },
              nextStep: { type: 'string' },
              connectFromNodeId: { type: 'string' },
              connectToNodeId: { type: 'string' },
              edgeId: { type: 'string' },
              edgeLabel: { type: 'string' },
              edgeKind: { type: 'string', enum: ['default', 'positive', 'negative', 'recovery'] },
              edgeConversionRate: { type: 'number' },
              zoneColor: { type: 'string', enum: ['slate', 'blue', 'emerald', 'amber', 'indigo'] },
            },
            required: ['id', 'kind', 'reason'],
          },
        },
      },
      required: ['verdict', 'headline', 'overallReason', 'phaseReviews', 'operations'],
    },
  };

  const consumeAuditStream = async (model: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite', thinkingLevel: 'low' | 'minimal') => {
    const stream = await ai.interactions.create(
      {
        model,
        input: prompt,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: thinkingLevel, max_output_tokens: 8192 },
        stream: true,
        store: false,
        response_format: responseFormat,
      },
      { timeout: model === 'gemini-4-hydrogen' ? 45000 : 45000, retries: { strategy: 'none' } } as InteractionRequestOpts,
    );

    let buf = '';
    let announcedVerdict = false;
    let announcedReviews = false;
    let announcedOps = false;

    for await (const event of stream) {
      if (event.event_type === 'error') {
        const streamErrMsg = event.error?.message || 'Erro no streaming da IA.';
        const errObj = new Error(streamErrMsg);
        (errObj as unknown as Record<string, unknown>).status =
          event.error?.code === 'service_unavailable' ? 503 : undefined;
        throw errObj;
      }
      if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
        buf += event.delta.text;

        if (!announcedVerdict && buf.includes('"overallReason"')) {
          announcedVerdict = true;
          const isOptimal = buf.includes('"already_optimal"');
          input.onEvent({
            type: 'status',
            message: isOptimal
              ? 'Parecer inicial: estrutura está bem alinhada. Detalhando por fase...'
              : 'Oportunidades encontradas! Montando sugestões para você aprovar...',
            charsReceived: buf.length,
          });
        } else if (!announcedReviews && buf.includes('"phaseReviews"')) {
          announcedReviews = true;
          input.onEvent({
            type: 'status',
            message: 'Analisando cada fase e o fluxo completo...',
            charsReceived: buf.length,
          });
        } else if (!announcedOps && buf.includes('"operations"')) {
          announcedOps = true;
          input.onEvent({
            type: 'status',
            message: 'Organizando a lista de alterações para revisão...',
            charsReceived: buf.length,
          });
        } else if (buf.length % 180 < event.delta.text.length) {
          input.onEvent({
            type: 'progress',
            charsReceived: buf.length,
          });
        }
      }
    }

    return buf;
  };

  let rawBuffer = '';
  const skipHydrogen = Date.now() < hydrogenCooldownUntil;
  let usedFallback = skipHydrogen;

  if (!skipHydrogen) {
    try {
      rawBuffer = await consumeAuditStream('gemini-4-hydrogen', 'low');
    } catch (err) {
      if (!shouldFallbackFromHydrogen(err)) {
        throw new Error(formatFriendlyGeminiError(err));
      }
      hydrogenCooldownUntil = Date.now() + 5 * 60 * 1000;
      usedFallback = true;
      input.onEvent({
        type: 'status',
        message: 'Modelo principal indisponível no momento — usando Gemini Flash Lite para resposta rápida...',
      });
    }
  } else {
    input.onEvent({
      type: 'status',
      message: 'Usando Gemini Flash Lite para auditoria rápida em tempo real...',
    });
  }

  if (usedFallback) {
    try {
      rawBuffer = await consumeAuditStream('gemini-3.5-flash-lite', 'minimal');
    } catch (err) {
      if (shouldFallbackFromHydrogen(err) && !isRateLimitError(err)) {
        input.onEvent({
          type: 'status',
          message: 'Alta demanda temporária no Gemini — tentando reconexão rápida...',
        });
        await new Promise((r) => setTimeout(r, 1200));
        try {
          rawBuffer = await consumeAuditStream('gemini-3.5-flash-lite', 'minimal');
        } catch (retryErr) {
          throw new Error(formatFriendlyGeminiError(retryErr));
        }
      } else {
        throw new Error(formatFriendlyGeminiError(err));
      }
    }
  }

  const trimmed = rawBuffer.trim();
  if (!trimmed) {
    throw new Error('A IA não retornou resposta na auditoria.');
  }

  let parsed: CanvasAuditPlan;
  try {
    parsed = JSON.parse(trimmed) as CanvasAuditPlan;
  } catch (parseErr) {
    console.error('AI Stream JSON Parse failed. Length:', trimmed.length, 'Tail:', trimmed.slice(-300), parseErr);
    throw new Error('A resposta da IA veio incompleta no streaming. Clique em Auditar IA para tentar novamente.');
  }
  const safeOps = Array.isArray(parsed.operations)
    ? parsed.operations.slice(0, 12).map((op, i) => ({
        ...op,
        id: op.id?.trim() || `op-${i + 1}`,
      }))
    : [];
  const normalizedPlan: CanvasAuditPlan = {
    verdict: safeOps.length === 0 ? 'already_optimal' : 'improvements_recommended',
    headline: parsed.headline || 'Auditoria concluída',
    overallReason: parsed.overallReason || '',
    phaseReviews: Array.isArray(parsed.phaseReviews) ? parsed.phaseReviews : [],
    operations: safeOps,
  };

  input.onEvent({ type: 'plan', plan: normalizedPlan });
  return normalizedPlan;
}

export interface SmartFunnelFilterSuggestion {
  id: string;
  label: string;
  description: string;
  accent: 'rose' | 'emerald' | 'amber' | 'blue' | 'violet';
  nodeIds: string[];
}

export async function generateSmartFunnelFilters(input: {
  funnel: Funnel;
  relatedFunnels?: Funnel[];
  brandContext?: BrandAiContextInput;
}): Promise<{ summary: string; filters: SmartFunnelFilterSuggestion[] }> {
  const ai = getAiClient();

  const allNodesIndex = new Set<string>();
  const projectMap = [input.funnel, ...(input.relatedFunnels ?? [])].slice(0, 12).map((f) => {
    for (const n of f.nodes) allNodesIndex.add(n.id);
    return {
      funnelId: f.id,
      name: f.name,
      isRoot: f.id === input.funnel.id,
      category: f.category,
      nodes: f.nodes.map((n) => ({
        id: n.id,
        label: n.label,
        subtitle: n.subtitle?.slice(0, 80),
        type: n.type,
        category: n.category,
        visitors: n.metrics.visitors,
        conversionRate: n.metrics.conversionRate,
        revenue: n.metrics.revenue,
        cost: n.metrics.cost,
        owner: n.whatsappConfig?.owner || undefined,
        hasSubfunnel: Boolean(n.childFunnelId || (n.subflow?.nodes?.length ?? 0) > 0),
        hasOpsRules: Boolean(n.opsRules?.criteria || n.opsRules?.qaGate || (n.opsRules?.checklist?.length ?? 0) > 0),
      })),
      edges: f.edges.map((e) => ({
        source: e.source,
        target: e.target,
        label: e.label,
        conversionRate: e.conversionRate,
        edgeKind: e.edgeKind,
      })),
    };
  });

  if (allNodesIndex.size === 0) {
    return { summary: 'Adicione etapas ao funil para receber filtros personalizados.', filters: [] };
  }

  const systemInstruction = `Você é um estrategista executivo analisando um negócio inteiro (funil principal + subfunis) para criar FILTROS INTELIGENTES personalizados para o dono da empresa.

REGRAS:
1. Crie entre 4 e 5 filtros REALMENTE úteis e específicos para ESTE projeto (nada genérico demais como "Tudo" ou "Páginas"). Exemplos do estilo certo (adapte ao negócio real que você está lendo!):
   - "Onde sai dinheiro" / "Oferta e preço"
   - "Risco de perda" / "Pontos críticos"
   - "Dependem de WhatsApp" / "Atendimento humano"
   - "Sem dono definido" / "Falta regra de QA"
   - "Prova e posicionamento" / "Concorrência e mercado"
   - "Subfunis aprofundáveis"
2. Cada filtro deve conter:
   - "id": identificador curto sem espaços (ex: "ticket_oferta")
   - "label": nome curto de 2 a 4 palavras (ex: "Oferta e planos")
   - "description": 1 frase simples explicando por que o dono deve olhar isso
   - "accent": "rose" | "emerald" | "amber" | "blue" | "violet"
   - "nodeIds": lista de IDs REAIS de cards (priorize incluir os IDs relevantes do funil principal e dos subfunis!)
3. Garanta que cada filtro tenha pelo menos 1 ID real existente no projeto.
4. Responda apenas em Português (Brasil) no JSON estruturado.`;

  const brandBlock = formatBrandContextPrompt(input.brandContext);
  const prompt = `${brandBlock ? `${brandBlock}\n\n` : ''}ESTRUTURA COMPLETA DO PROJETO:
${JSON.stringify(projectMap)}`;

  const interaction = await createInteractionWithFallback(
    ai,
    {
      input: prompt,
      system_instruction: systemInstruction,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            filters: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  label: { type: 'string' },
                  description: { type: 'string' },
                  accent: { type: 'string', enum: ['rose', 'emerald', 'amber', 'blue', 'violet'] },
                  nodeIds: { type: 'array', items: { type: 'string' } },
                },
                required: ['id', 'label', 'description', 'accent', 'nodeIds'],
              },
            },
          },
          required: ['summary', 'filters'],
        },
      },
    },
    45000,
  );

  const raw = interaction.output_text?.trim() || '';
  if (!raw) {
    throw new Error('A IA não retornou sugestões de filtros no momento.');
  }
  const parsed = JSON.parse(raw) as {
    summary?: string;
    filters?: SmartFunnelFilterSuggestion[];
  };
  const validFilters = (Array.isArray(parsed.filters) ? parsed.filters : [])
    .map((f, idx) => ({
      id: (f.id || `filter-${idx + 1}`).replace(/\s+/g, '_').toLowerCase(),
      label: String(f.label || '').trim().slice(0, 32),
      description: String(f.description || '').trim(),
      accent: (['rose', 'emerald', 'amber', 'blue', 'violet'].includes(f.accent)
        ? f.accent
        : 'blue') as SmartFunnelFilterSuggestion['accent'],
      nodeIds: Array.from(
        new Set((Array.isArray(f.nodeIds) ? f.nodeIds : []).filter((id) => allNodesIndex.has(id))),
      ),
    }))
    .filter((f) => f.label && f.nodeIds.length > 0)
    .slice(0, 6);

  return {
    summary: String(parsed.summary || '').trim(),
    filters: validFilters,
  };
}

export interface GenerateAiSubfunnelResult {
  name: string;
  description: string;
  rationale: string;
  nodes: FunnelNode[];
  edges: FunnelEdge[];
  zones: FunnelZone[];
}

export async function generateAiSubfunnelForNode(input: {
  parentFunnel: Funnel;
  targetNode: FunnelNode;
  relatedFunnels?: Funnel[];
  brandContext?: BrandAiContextInput;
  brainSummary?: string;
}): Promise<GenerateAiSubfunnelResult> {
  const ai = getAiClient();
  const catalogSet = new Set<string>(NODE_CATALOG.map((c) => c.type));
  const catalogMap = new Map(NODE_CATALOG.map((c) => [c.type, c]));

  const incoming = input.parentFunnel.edges
    .filter((e) => e.target === input.targetNode.id)
    .map((e) => {
      const src = input.parentFunnel.nodes.find((n) => n.id === e.source);
      return { from: src?.label ?? e.source, type: src?.type, label: e.label, rate: e.conversionRate };
    });
  const outgoing = input.parentFunnel.edges
    .filter((e) => e.source === input.targetNode.id)
    .map((e) => {
      const dst = input.parentFunnel.nodes.find((n) => n.id === e.target);
      return { to: dst?.label ?? e.target, type: dst?.type, label: e.label, rate: e.conversionRate };
    });

  const parentSummary = {
    name: input.parentFunnel.name,
    category: input.parentFunnel.category,
    description: input.parentFunnel.description,
    nodes: input.parentFunnel.nodes.map((n) => ({
      id: n.id,
      type: n.type,
      label: n.label,
      subtitle: n.subtitle,
      conversionRate: n.metrics.conversionRate,
      offerStatus: n.offerState?.status,
    })),
    edges: input.parentFunnel.edges.map((e) => ({
      source: e.source,
      target: e.target,
      label: e.label,
      rate: e.conversionRate,
    })),
  };

  const relatedSummary = (input.relatedFunnels ?? []).slice(0, 6).map((rf) => ({
    name: rf.name,
    owner: rf.ownerEntityLabel,
    nodes: rf.nodes.slice(0, 12).map((n) => `${n.label} (${n.type})`),
  }));

  const targetDetails = {
    id: input.targetNode.id,
    type: input.targetNode.type,
    category: input.targetNode.category,
    label: input.targetNode.label,
    subtitle: input.targetNode.subtitle,
    metrics: input.targetNode.metrics,
    opsRules: input.targetNode.opsRules,
    slaConfig: input.targetNode.slaConfig,
    offerState: input.targetNode.offerState,
    whatsappConfig: input.targetNode.whatsappConfig,
    dossierNotes: input.targetNode.dossier?.notes,
    scripts: input.targetNode.dossier?.scripts?.slice(0, 4).map((s) => ({ title: s.title, content: s.content.slice(0, 220) })),
    incoming,
    outgoing,
  };

  const systemInstruction = `Você é o arquiteto sênior de funis e operações do VektorFunnel.
Sua missão: ler TODO o contexto do negócio (Cérebro da empresa, marca, produtos, playbooks, metas, tarefas, funil principal, etapas vizinhas, subfunis existentes e regras da etapa-alvo) e projetar o MELHOR subfunil interno possível especificamente para aprofundar a etapa-alvo.

REGRAS OBRIGATÓRIAS:
1. Crie entre 4 e 8 etapas (nodes) altamente específicas para ESTA etapa e ESTE negócio — nunca faça algo genérico!
2. Use SOMENTE valores válidos de "type" do catálogo fornecido abaixo.
3. Inclua ramificação real quando fizer sentido (ex: caminho de sucesso vs recuperação / Plano B / objeção / no-show / timeout).
4. Para cada etapa operacional/humana relevante, preencha "slaMinutes" (ex: 15, 60, 120, 1440), "owner" e "playbookScript" (mensagem pronta e real adaptada ao produto/tom de voz da marca, usando {{nome}}).
5. Se houver oferta/lote/upsell/downsell, preencha "offerStatus" (active | lot_1 | lot_2 | promo | sold_out | upsell_active) e "priceLabel".
6. Conecte todos os nós com "edges" coerentes usando os "key" criados por você, com "conversionRate" realista (0–100) e "label" curto.
7. Crie 2 a 3 "zones" (fases) opcionais para organizar o subfunil visualmente.
8. Responda exclusivamente em Português (Brasil) no JSON estruturado.`;

  const brandBlock = formatBrandContextPrompt(input.brandContext);
  const prompt = [
    brandBlock ? `CONTEXTO DA MARCA & PRODUTOS:\n${brandBlock}` : '',
    input.brainSummary ? `CÉREBRO COMPLETO DA EMPRESA (IDEIAS, PLAYBOOKS, METAS, TAREFAS):\n${input.brainSummary}` : '',
    `ETAPA-ALVO ONDE ESTE SUBFUNIL SERÁ CRIADO:\n${JSON.stringify(targetDetails)}`,
    `FUNIL PRINCIPAL:\n${JSON.stringify(parentSummary)}`,
    relatedSummary.length ? `OUTROS SUBFUNIS DO PROJETO:\n${JSON.stringify(relatedSummary)}` : '',
    `CATÁLOGO DE TIPOS VÁLIDOS:\n${buildCatalogGuide()}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const interaction = await createInteractionWithFallback(
    ai,
    {
      input: prompt,
      system_instruction: systemInstruction,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            description: { type: 'string' },
            rationale: { type: 'string' },
            nodes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  key: { type: 'string' },
                  type: { type: 'string' },
                  label: { type: 'string' },
                  subtitle: { type: 'string' },
                  conversionRate: { type: 'number' },
                  owner: { type: 'string' },
                  slaMinutes: { type: 'number' },
                  advanceCriteria: { type: 'string' },
                  playbookScript: { type: 'string' },
                  offerStatus: { type: 'string' },
                  priceLabel: { type: 'string' },
                },
                required: ['key', 'type', 'label'],
              },
            },
            edges: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  from: { type: 'string' },
                  to: { type: 'string' },
                  label: { type: 'string' },
                  conversionRate: { type: 'number' },
                },
                required: ['from', 'to'],
              },
            },
            zones: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  label: { type: 'string' },
                  color: { type: 'string', enum: ['slate', 'blue', 'emerald', 'amber', 'indigo'] },
                  nodeKeys: { type: 'array', items: { type: 'string' } },
                },
                required: ['label', 'nodeKeys'],
              },
            },
          },
          required: ['name', 'description', 'rationale', 'nodes', 'edges'],
        },
      },
    },
    55000,
  );

  const raw = interaction.output_text?.trim() || '';
  if (!raw) {
    throw new Error('A IA não retornou a estrutura do subfunil. Tente novamente em instantes.');
  }

  const parsed = JSON.parse(raw) as {
    name?: string;
    description?: string;
    rationale?: string;
    nodes?: Array<{
      key: string;
      type: string;
      label: string;
      subtitle?: string;
      conversionRate?: number;
      owner?: string;
      slaMinutes?: number;
      advanceCriteria?: string;
      playbookScript?: string;
      offerStatus?: string;
      priceLabel?: string;
    }>;
    edges?: Array<{ from: string; to: string; label?: string; conversionRate?: number }>;
    zones?: Array<{ label: string; color?: string; nodeKeys?: string[] }>;
  };

  const validOfferStatuses = new Set([
    'draft', 'active', 'lot_1', 'lot_2', 'lot_3', 'promo', 'paused', 'sold_out', 'closed_cart', 'upsell_active',
  ]);
  const idByKey = new Map<string, string>();
  const typeByKey = new Map<string, NodeTypeId>();
  const suffix = crypto.randomBytes(3).toString('hex');

  const rawNodes = (Array.isArray(parsed.nodes) ? parsed.nodes : []).slice(0, 10);
  if (rawNodes.length === 0) {
    throw new Error('A IA gerou um subfunil vazio. Tente novamente.');
  }

  const builtNodes: FunnelNode[] = rawNodes.map((rn, idx) => {
    const safeType: NodeTypeId = catalogSet.has(rn.type) ? (rn.type as NodeTypeId) : 'whatsapp_flow';
    const cat = catalogMap.get(safeType);
    const id = `n-ai-${suffix}-${idx}`;
    idByKey.set(rn.key, id);
    typeByKey.set(rn.key, safeType);

    const hasSla = Boolean(rn.slaMinutes || rn.playbookScript || rn.owner || rn.advanceCriteria);
    const hasOffer = Boolean(rn.offerStatus && validOfferStatuses.has(rn.offerStatus));

    return {
      id,
      type: safeType,
      category: cat?.category ?? 'action',
      label: String(rn.label || cat?.label || 'Etapa').trim().slice(0, 80),
      subtitle: rn.subtitle ? String(rn.subtitle).trim().slice(0, 120) : cat?.shortDesc,
      x: 100 + idx * 320,
      y: 120,
      metrics: {
        visitors: 0,
        conversions: 0,
        conversionRate:
          typeof rn.conversionRate === 'number' && Number.isFinite(rn.conversionRate)
            ? Math.max(0, Math.min(100, Math.round(rn.conversionRate)))
            : (cat?.defaultConversionRate ?? 50),
        cost: 0,
        revenue: 0,
      },
      slaConfig: hasSla
        ? {
            maxMinutes:
              typeof rn.slaMinutes === 'number' && rn.slaMinutes > 0
                ? Math.round(rn.slaMinutes)
                : 120,
            alertEnabled: Boolean(rn.slaMinutes && rn.slaMinutes > 0),
            owner: rn.owner ? String(rn.owner).trim().slice(0, 80) : undefined,
            advanceCriteria: rn.advanceCriteria ? String(rn.advanceCriteria).trim().slice(0, 220) : undefined,
            playbookScript: rn.playbookScript ? String(rn.playbookScript).trim().slice(0, 600) : undefined,
          }
        : undefined,
      offerState: hasOffer
        ? {
            status: rn.offerStatus as NonNullable<FunnelNode['offerState']>['status'],
            priceLabel: rn.priceLabel ? String(rn.priceLabel).trim().slice(0, 40) : undefined,
            fallbackAction: 'none',
          }
        : undefined,
    };
  });

  const builtEdges: FunnelEdge[] = (Array.isArray(parsed.edges) ? parsed.edges : [])
    .map((re, idx) => {
      const source = idByKey.get(re.from);
      const target = idByKey.get(re.to);
      const srcType = typeByKey.get(re.from);
      const dstType = typeByKey.get(re.to);
      if (!source || !target || source === target || !srcType || !dstType) return null;
      return {
        id: `e-ai-${suffix}-${idx}`,
        source,
        target,
        label: re.label ? String(re.label).trim().slice(0, 48) : undefined,
        conversionRate:
          typeof re.conversionRate === 'number' && Number.isFinite(re.conversionRate)
            ? Math.max(0, Math.min(100, Math.round(re.conversionRate)))
            : 50,
        volume: 0,
        edgeKind: inferEdgeKind(srcType, dstType),
      } as FunnelEdge;
    })
    .filter((e): e is FunnelEdge => Boolean(e));

  const layouted = autoLayoutWithZones(builtNodes, builtEdges);
  const posById = new Map(layouted.nodes.map((n) => [n.id, n]));
  const builtZones: FunnelZone[] = (Array.isArray(parsed.zones) ? parsed.zones : [])
    .map((rz, idx) => {
      const members = (rz.nodeKeys ?? [])
        .map((k) => idByKey.get(k))
        .filter((id): id is string => Boolean(id))
        .map((id) => posById.get(id))
        .filter((n): n is FunnelNode => Boolean(n));
      if (members.length === 0) return null;
      const minX = Math.min(...members.map((m) => m.x));
      const minY = Math.min(...members.map((m) => m.y));
      const maxX = Math.max(
        ...members.map((m) => m.x + getNodeDefaultDimensions(m).width),
      );
      const maxY = Math.max(
        ...members.map((m) => m.y + getNodeDefaultDimensions(m).height),
      );
      const validColors: FunnelZone['color'][] = ['slate', 'blue', 'emerald', 'amber', 'indigo'];
      const color = validColors.includes(rz.color as FunnelZone['color'])
        ? (rz.color as FunnelZone['color'])
        : validColors[idx % validColors.length];
      return {
        id: `z-ai-${suffix}-${idx}`,
        label: String(rz.label || `Fase ${idx + 1}`).trim().slice(0, 60),
        color,
        x: minX - 28,
        y: minY - 46,
        width: maxX - minX + 56,
        height: maxY - minY + 72,
      } as FunnelZone;
    })
    .filter((z): z is FunnelZone => Boolean(z));

  return {
    name: String(parsed.name || `Subfunil IA · ${input.targetNode.label}`).trim().slice(0, 120),
    description: String(
      parsed.description || `Subfunil projetado por IA com contexto completo para "${input.targetNode.label}".`,
    )
      .trim()
      .slice(0, 420),
    rationale: String(parsed.rationale || '').trim(),
    nodes: layouted.nodes,
    edges: builtEdges,
    zones: builtZones,
  };
}


