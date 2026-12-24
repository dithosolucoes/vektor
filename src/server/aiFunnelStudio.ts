import crypto from 'node:crypto';
import { autoLayoutWithZones } from '../shared/autoLayout.ts';
import { sanitizeNodeSpec } from '../shared/extendedNodeSpecs.ts';
import { inferEdgeKind } from '../shared/funnelMath.ts';
import type {
  AiStudioAnswer,
  AiStudioBuildResponse,
  AiStudioChatMessage,
  AiStudioCritiqueReport,
  AiStudioFocusMode,
  AiStudioFunnelPayload,
  AiStudioRefineResponse,
  AiStudioStrategyResponse,
  FunnelStrategyBlueprint,
} from '../shared/aiStudioTypes.ts';
import {
  NODE_CATALOG,
  type EdgeKind,
  type Funnel,
  type FunnelDocumentRecord,
  type FunnelEdge,
  type FunnelNode,
  type FunnelZone,
  type NodeTypeId,
} from '../shared/types.ts';
import {
  applyAuditOperationsToFunnel,
  createInteractionWithFallback,
  formatBrandContextPrompt,
  getAiClient,
  type BrandAiContextInput,
  type CanvasAuditOperation,
} from './aiArchitect.ts';

function buildFocusedCatalogGuide(focusMode: AiStudioFocusMode): string {
  const infraTypes = new Set<string>([
    'meta_bm_vault',
    'meta_bm_operational',
    'meta_waba_account',
    'meta_wa_chip',
    'meta_hsm_template',
    'meta_health_monitor',
    'meta_failover_router',
    'meta_error_triage',
    'meta_warmup_ramp',
    'meta_quarantine_appeal',
    'lgpd_consent',
    'suppression_list',
    'frequency_cap',
    'business_hours_gate',
    'flow_loop_retry',
    'data_enrichment',
    'webhook_source',
    'webhook_out',
    'crm_tag',
    'auto_action',
    'auto_wait',
    'auto_condition',
    'api_request',
  ]);

  const filtered =
    focusMode === 'infra'
      ? NODE_CATALOG
      : NODE_CATALOG.filter((c) => !c.type.startsWith('meta_'));

  const ordered =
    focusMode === 'infra'
      ? [
          ...filtered.filter((c) => infraTypes.has(c.type)),
          ...filtered.filter((c) => !infraTypes.has(c.type)).slice(0, 60),
        ]
      : filtered;

  return ordered
    .map((c) => `- ${c.type} (${c.category}): ${c.label} — ${c.shortDesc}`)
    .join('\n');
}

function buildStrategyMarkdownDoc(
  strategy: FunnelStrategyBlueprint,
  critique?: AiStudioCritiqueReport,
): string {
  const lines: string[] = [
    `# Plano Estratégico — ${strategy.title}`,
    '',
    `## Tese de Negócio`,
    strategy.businessThesis,
    '',
    `- **Público-alvo:** ${strategy.targetAudience}`,
    `- **Oferta principal:** ${strategy.coreOffer} (Ticket estimado: R$ ${strategy.avgTicketEstimate})`,
    `- **Objetivo / Receita:** ${strategy.revenueGoalNote}`,
    '',
    `## Escada de Valor`,
    ...strategy.valueLadder.map(
      (v) => `- **${v.stage}** — ${v.offer} (${v.price}): ${v.purpose}`,
    ),
    '',
    `## Objeções & Contra-ataques`,
    ...strategy.objections.map(
      (o) => `- **"${o.objection}"** → ${o.counterMove} *(tratada em: ${o.whereHandled})*`,
    ),
    '',
    `## Fases do Funil`,
    ...strategy.phasesPlan.map(
      (p) => `- **${p.name}** (${p.goal}): ${p.keyMoves.join('; ')}`,
    ),
    '',
    `## Plano de Recuperação & Vazamentos`,
    ...strategy.recoveryPlan.map((r) => `- ${r}`),
    '',
    `## Metas & Benchmarks Esperados`,
    `- Tráfego → Lead: ${strategy.expectedBenchmarks.trafficToLeadPct}`,
    `- Lead → Checkout/Reunião: ${strategy.expectedBenchmarks.leadToCheckoutPct}`,
    `- Checkout/Reunião → Venda: ${strategy.expectedBenchmarks.checkoutToSalePct}`,
    `- Conversão geral: ${strategy.expectedBenchmarks.overallConversionNote}`,
    `- Maior risco: ${strategy.expectedBenchmarks.biggestRisk}`,
    '',
    `## Recomendações Inteligentes`,
    ...strategy.smartRecommendations.map((r) => `- ${r}`),
  ];

  if (critique) {
    lines.push(
      '',
      `## Auditoria do Head de Conversão (Nota: ${critique.score}/100)`,
      critique.verdict,
      `- Estratégia: ${critique.pillars.strategy}/100 | Conversão & Recuperação: ${critique.pillars.conversionAndRecovery}/100 | Copy: ${critique.pillars.copyAndMessages}/100 | Clareza Visual: ${critique.pillars.visualClarity}/100`,
    );
    if (critique.fixesApplied.length > 0) {
      lines.push('', '### Correções aplicadas automaticamente:');
      for (const f of critique.fixesApplied) lines.push(`- ${f}`);
    }
    if (critique.remainingWarnings.length > 0) {
      lines.push('', '### Pontos de atenção para acompanhar:');
      for (const w of critique.remainingWarnings) lines.push(`- ${w}`);
    }
  }

  return lines.join('\n');
}

export interface GraphIntegrityReport {
  issues: string[];
  orphanNodeIds: string[];
  deadEndNodeIds: string[];
  recoveryMissingNodeIds: string[];
  missingCopyNodeIds: string[];
}

function auditGraphIntegrity(nodes: FunnelNode[], edges: FunnelEdge[]): GraphIntegrityReport {
  const incoming = new Map<string, number>();
  const outgoing = new Map<string, FunnelEdge[]>();
  for (const n of nodes) {
    incoming.set(n.id, 0);
    outgoing.set(n.id, []);
  }
  for (const e of edges) {
    incoming.set(e.target, (incoming.get(e.target) ?? 0) + 1);
    outgoing.get(e.source)?.push(e);
  }

  const terminalTypes = new Set<string>([
    'purchase',
    'assisted_sale',
    'contract_won',
    'subscription_mrr',
    'opt_out',
    'lead_lost',
    'upsell',
    'downsell',
    'ecom_delivered',
    'ecom_reorder',
    'cs_annual_renewal',
    'cs_completion_cert',
    'customer_vip',
    'customer_winback',
    'meta_quarantine_appeal',
    'commission_released',
    'contract_signed_kyc',
  ]);

  const dropOffTypes = new Set<string>([
    'wa_no_reply',
    'pix_expired',
    'checkout_abandon',
    'card_declined',
    'no_show',
    'delivery_failed',
    'subscription_overdue',
  ]);

  const orphanNodeIds: string[] = [];
  const deadEndNodeIds: string[] = [];
  const recoveryMissingNodeIds: string[] = [];
  const missingCopyNodeIds: string[] = [];
  const issues: string[] = [];

  for (const n of nodes) {
    const inc = incoming.get(n.id) ?? 0;
    const out = outgoing.get(n.id) ?? [];

    if (inc === 0 && out.length === 0 && nodes.length > 1) {
      orphanNodeIds.push(n.id);
      issues.push(`Card isolado sem nenhuma conexão: "${n.label}" (${n.type}).`);
    }

    if (
      inc > 0 &&
      out.length === 0 &&
      !terminalTypes.has(n.type) &&
      n.category !== 'sales' &&
      !n.type.includes('lost') &&
      !n.type.includes('opt_out')
    ) {
      deadEndNodeIds.push(n.id);
      if (dropOffTypes.has(n.type)) {
        recoveryMissingNodeIds.push(n.id);
        issues.push(`Vazamento sem plano de recuperação: "${n.label}" (${n.type}) não leva a follow-up/resgate nem encerramento.`);
      } else {
        issues.push(`Etapa sem saída definida: "${n.label}" (${n.type}) termina sem próximo passo.`);
      }
    }

    if (
      (n.type === 'whatsapp_blast' || n.type === 'whatsapp_flow' || n.type === 'email_sequence' || n.type === 'voice_drop') &&
      (!n.whatsappConfig?.exactMessage || n.whatsappConfig.exactMessage.trim().length < 25)
    ) {
      missingCopyNodeIds.push(n.id);
      issues.push(`Copy fraca ou vazia no card "${n.label}" (${n.type}).`);
    }
  }

  return { issues, orphanNodeIds, deadEndNodeIds, recoveryMissingNodeIds, missingCopyNodeIds };
}

function countRulesPreserved(nodes: FunnelNode[]): number {
  let count = 0;
  for (const n of nodes) {
    const ops = n.opsRules;
    if (
      ops &&
      (ops.criteria || ops.qaGate || ops.thinker || ops.example || (ops.checklist && ops.checklist.length > 0))
    ) {
      count++;
    }
  }
  return count;
}

function makeFunnelFromPayload(payload: AiStudioFunnelPayload): Funnel {
  const now = new Date().toISOString();
  return {
    id: 'studio-preview',
    name: payload.name,
    description: payload.description,
    category: payload.category,
    mode: payload.mode,
    status: payload.status,
    zones: payload.zones,
    nodes: payload.nodes,
    edges: payload.edges,
    documents: payload.documents,
    currency: 'BRL',
    leads: [],
    variations: [],
    createdAt: now,
    updatedAt: now,
  };
}

function cleanAndRelayoutFunnel(
  nodes: FunnelNode[],
  edges: FunnelEdge[],
  zones: FunnelZone[],
): { nodes: FunnelNode[]; edges: FunnelEdge[]; zones: FunnelZone[] } {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const seenPairs = new Set<string>();
  const dedupEdges: FunnelEdge[] = [];
  for (const e of edges) {
    if (!nodeMap.has(e.source) || !nodeMap.has(e.target) || e.source === e.target) continue;
    const key = `${e.source}->${e.target}:${(e.label ?? '').trim().toLowerCase()}`;
    if (seenPairs.has(key)) continue;
    seenPairs.add(key);
    dedupEdges.push(e);
  }
  const laid = autoLayoutWithZones(nodes, dedupEdges, zones, true);
  return { nodes: laid.nodes, edges: dedupEdges, zones: laid.zones };
}

// ============================================================================
// AGENT 1: Estrategista de Negócio (diagnóstico inteligente + plano sem cards)
// ============================================================================
export async function runStrategistStep(input: {
  brief: string;
  focusMode: AiStudioFocusMode;
  funnelName?: string;
  brandContext?: BrandAiContextInput;
  answers?: AiStudioAnswer[];
  previousStrategy?: FunnelStrategyBlueprint;
  adjustmentNote?: string;
  skipQuestions?: boolean;
}): Promise<AiStudioStrategyResponse> {
  const ai = getAiClient();
  const brief = input.brief.trim();
  if (brief.length < 10) {
    throw new Error('Conte um pouco mais sobre o negócio ou objetivo (mínimo 10 caracteres).');
  }

  const brandBlock = formatBrandContextPrompt(input.brandContext);
  const answersBlock =
    input.answers && input.answers.length > 0
      ? `\nRESPOSTAS DO USUÁRIO ÀS PERGUNTAS DE DIAGNÓSTICO:\n${input.answers
          .map((a) => `- Pergunta: ${a.question}\n  Resposta: ${a.answer}`)
          .join('\n')}\n`
      : '';
  const prevStrategyBlock =
    input.previousStrategy && input.adjustmentNote
      ? `\nPLANO ANTERIOR:\n${JSON.stringify(input.previousStrategy)}\n\nAJUSTE PEDIDO PELO USUÁRIO:\n${input.adjustmentNote}\n`
      : '';

  const isInfra = input.focusMode === 'infra';
  const mustDecideReady =
    Boolean(input.skipQuestions) ||
    Boolean(input.answers && input.answers.length > 0) ||
    Boolean(input.previousStrategy && input.adjustmentNote);

  const systemInstruction = `Você é um **Diretor de Receita e Estrategista de Negócios Sênior** (estilo CFO + Head de Growth que já escalou operações de R$ 100k a R$ 10M/mês no Brasil).
Sua função agora NÃO é desenhar cards, JSON ou fluxograma. Sua função é **PENSAR NEGÓCIO DE VERDADE**.

MODO ATUAL: ${
    isInfra
      ? 'ARQUITETURA TÉCNICA & INFRAESTRUTURA (WhatsApp API, Meta BMs, WABAs, chips, failover, contingência, webhooks, LGPD).'
      : 'ESTRATÉGIA COMERCIAL & CONVERSÃO (oferta, ICP, ticket, objeções, canal, escada de valor, fechamento e recuperação de receita). NÃO enfie complexidade de BM/chip/webhook a menos que o usuário peça!'
  }

COMO AGIR:
1. ${
    mustDecideReady
      ? 'VOCÊ DEVE retornar status = "strategy_ready" agora, entregando um plano estratégico completo e brilhante em Português (Brasil).'
      : isInfra
        ? 'Avalie se o briefing tem volume, criticidade e estrutura de ativos claros. Se estiver vago ou curto (faltando volume/dia, nº de chips/BMs, objetivo de contingência ou SLA), retorne status = "needs_clarification" com 3 a 4 perguntas cirúrgicas e opções clicáveis rápidas. Se o briefing já for rico e detalhado, retorne status = "strategy_ready" direto.'
        : 'Avalie se o briefing tem o mínimo para uma estratégia de negócio REAL (oferta + ticket aproximado, público/dor principal, canal de aquisição/fechamento, e estágio/meta). Se o usuário escreveu algo vago (ex: "quero um funil pra vender curso", "funil de WhatsApp", "preciso captar leads"), retorne status = "needs_clarification" com 3 a 4 perguntas MATADORAS de quem entende de negócios (curtas, práticas, com 3-4 opções clicáveis realistas). Se o briefing já vier detalhado (oferta, ticket, canais e mecanismo claros), retorne status = "strategy_ready" direto.'
  }
2. Quando entregar "strategy_ready":
   - Escreva como sócio-diretor que enxerga onde o dinheiro entra e onde vaza.
   - **businessThesis**: 2-3 frases afiadas explicando a lógica econômica e psicológica do porquê esse desenho vence.
   - **valueLadder**: escada de valor realista coerente com o ticket (ex: entrada/isca, principal, order bump, upsell, downsell ou recorrência). Se a marca já tem produtos cadastrados, USE os produtos e tickets reais dela!
   - **objections**: 3 a 5 objeções REAIS daquele comprador brasileiro + contra-ataque específico + em qual etapa matar.
   - **phasesPlan**: 4 a 6 fases claras (ou mais se infra enterprise) com objetivo e jogadas-chave.
   - **recoveryPlan**: exatamente como resgatar dinheiro que quase saiu (ex: silêncio no WhatsApp, Pix expirado, no-show, proposta parada, cartão recusado — ou failover/quarentena no modo infra).
   - **expectedBenchmarks**: números realistas de mercado brasileiro (sem fantasia de 80% de conversão!). Aponte o **biggestRisk**.
   - **smartRecommendations**: 3 a 4 sacadas não-óbvias que um iniciante não veria (ex: "não mande tráfego frio direto pro preço", "use áudio curto de 20s antes da janela 24h fechar", "filtre curioso antes de ocupar agenda de closer").
3. Responda APENAS em Português (Brasil) com JSON válido.`;

  const prompt = `${input.funnelName ? `Nome desejado do funil: ${input.funnelName}\n` : ''}${brandBlock}
BRIEFING DO USUÁRIO:
${brief}
${answersBlock}${prevStrategyBlock}`;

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
            status: { type: 'string', enum: ['needs_clarification', 'strategy_ready'] },
            strategistNote: { type: 'string' },
            questions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  question: { type: 'string' },
                  placeholder: { type: 'string' },
                  options: { type: 'array', items: { type: 'string' } },
                  required: { type: 'boolean' },
                },
                required: ['id', 'question', 'placeholder'],
              },
            },
            strategy: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                category: {
                  type: 'string',
                  enum: ['trafego', 'disparo', 'lancamento', 'perpetuo', 'high_ticket', 'ecommerce'],
                },
                businessThesis: { type: 'string' },
                targetAudience: { type: 'string' },
                coreOffer: { type: 'string' },
                avgTicketEstimate: { type: 'number' },
                revenueGoalNote: { type: 'string' },
                valueLadder: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      stage: { type: 'string' },
                      offer: { type: 'string' },
                      price: { type: 'string' },
                      purpose: { type: 'string' },
                    },
                    required: ['stage', 'offer', 'price', 'purpose'],
                  },
                },
                objections: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      objection: { type: 'string' },
                      counterMove: { type: 'string' },
                      whereHandled: { type: 'string' },
                    },
                    required: ['objection', 'counterMove', 'whereHandled'],
                  },
                },
                phasesPlan: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      name: { type: 'string' },
                      goal: { type: 'string' },
                      keyMoves: { type: 'array', items: { type: 'string' } },
                    },
                    required: ['name', 'goal', 'keyMoves'],
                  },
                },
                recoveryPlan: { type: 'array', items: { type: 'string' } },
                expectedBenchmarks: {
                  type: 'object',
                  properties: {
                    trafficToLeadPct: { type: 'string' },
                    leadToCheckoutPct: { type: 'string' },
                    checkoutToSalePct: { type: 'string' },
                    overallConversionNote: { type: 'string' },
                    biggestRisk: { type: 'string' },
                  },
                  required: [
                    'trafficToLeadPct',
                    'leadToCheckoutPct',
                    'checkoutToSalePct',
                    'overallConversionNote',
                    'biggestRisk',
                  ],
                },
                smartRecommendations: { type: 'array', items: { type: 'string' } },
                suggestedNodesCount: { type: 'string' },
              },
              required: [
                'title',
                'category',
                'businessThesis',
                'targetAudience',
                'coreOffer',
                'avgTicketEstimate',
                'revenueGoalNote',
                'valueLadder',
                'objections',
                'phasesPlan',
                'recoveryPlan',
                'expectedBenchmarks',
                'smartRecommendations',
                'suggestedNodesCount',
              ],
            },
          },
          required: ['status', 'strategistNote'],
        },
      },
    },
    65000,
    { maxOutputTokens: 8192, hydrogenTimeoutMs: 45000, thinkingLevel: 'medium' },
  );

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('O Estrategista não retornou uma análise válida.');
  }

  const parsed = JSON.parse(rawText) as {
    status: 'needs_clarification' | 'strategy_ready';
    strategistNote: string;
    questions?: Array<{
      id: string;
      question: string;
      placeholder: string;
      options?: string[];
      required?: boolean;
    }>;
    strategy?: FunnelStrategyBlueprint;
  };

  if (mustDecideReady && !parsed.strategy) {
    throw new Error('O Estrategista não consolidou o plano. Tente detalhar um pouco mais e gerar novamente.');
  }

  return {
    status: parsed.strategy && mustDecideReady ? 'strategy_ready' : parsed.status,
    focusMode: input.focusMode,
    strategistNote: parsed.strategistNote || 'Diagnóstico concluído.',
    questions: parsed.questions?.slice(0, 4),
    strategy: parsed.strategy,
  };
}

// ============================================================================
// AGENT 2 (Arquiteto Visual) + AGENT 3 (Head de Conversão / Crítico)
// ============================================================================
interface RawBuildOutput {
  name: string;
  description: string;
  category: Funnel['category'];
  mode: Funnel['mode'];
  summary: string;
  phases: Array<{
    id: string;
    label: string;
    color: FunnelZone['color'];
  }>;
  nodes: Array<{
    id: string;
    type: string;
    label: string;
    subtitle?: string;
    phase: string;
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
  }>;
  edges: Array<{
    source: string;
    target: string;
    label?: string;
    conversionRate?: number;
    volume?: number;
    edgeKind?: EdgeKind;
  }>;
}

interface RawCriticOutput {
  score: number;
  verdict: string;
  pillars: {
    strategy: number;
    conversionAndRecovery: number;
    copyAndMessages: number;
    visualClarity: number;
  };
  issuesFound: string[];
  fixesSummary: string[];
  remainingWarnings: string[];
  operations: CanvasAuditOperation[];
}

function summarizeGraphForCritic(nodes: FunnelNode[], edges: FunnelEdge[]): string {
  const nodeLines = nodes.map((n) => {
    const msg = n.whatsappConfig?.exactMessage
      ? ` | msg: "${n.whatsappConfig.exactMessage.slice(0, 120)}"`
      : '';
    const rev = n.metrics.revenue > 0 ? ` | rev: R$${n.metrics.revenue}` : '';
    const crit = n.opsRules?.criteria ? ` | crit: ${n.opsRules.criteria.slice(0, 80)}` : '';
    return `[${n.id}] ${n.type} "${n.label}" (fase: ${n.opsRules?.phase ?? '—'} | vis:${n.metrics.visitors} conv:${n.metrics.conversionRate}%${rev}${msg}${crit})`;
  });
  const edgeLines = edges.map(
    (e) => `${e.source} -> ${e.target} [${e.edgeKind ?? 'default'}] "${e.label ?? ''}" (${e.conversionRate}% | vol:${e.volume})`,
  );
  return `NÓS (${nodes.length}):\n${nodeLines.join('\n')}\n\nSETAS (${edges.length}):\n${edgeLines.join('\n')}`;
}

export async function runStudioBuildAndCritique(input: {
  brief: string;
  strategy: FunnelStrategyBlueprint;
  focusMode: AiStudioFocusMode;
  funnelName?: string;
  brandContext?: BrandAiContextInput;
}): Promise<AiStudioBuildResponse> {
  const ai = getAiClient();
  const isInfra = input.focusMode === 'infra';
  const catalogGuide = buildFocusedCatalogGuide(input.focusMode);
  const brandBlock = formatBrandContextPrompt(input.brandContext);

  // ---- PASS A: ARQUITETO VISUAL ----
  const architectSystem = `Você é o **Arquiteto Visual Sênior** do VektorFunnel.
A estratégia de negócio já foi PENSADA e APROVADA pelo Estrategista. Seu trabalho é traduzir esse plano em um funil visual IMPECÁVEL, limpo, navegável e com copy real pronta para uso.

REGRAS:
1. USE APENAS tipos válidos deste catálogo:
${catalogGuide}
2. ${
    isInfra
      ? 'MODO INFRAESTRUTURA: crie cards separados para cada ativo pedido (BM, WABA, chip, template HSM, monitor de saúde, roteador de failover, triagem de erro, aquecimento, quarentena). Preencha "nodeSpec" e "criteria"/"qaGate"/"checklist" com regras técnicas reais.'
      : 'MODO COMERCIAL: mantenha o mapa limpo e poderoso (12 a 22 cards bem conectados). NÃO invente cards de infraestrutura Meta/BM/WABA. Foque em aquisição, oferta, qualificação, objeções, checkout/proposta, venda, order bump/upsell/downsell e recuperação real!'
  }
3. COPY REAL E VENDEDORA: em todo card de mensagem/WhatsApp/e-mail/áudio/proposta, escreva "exactMessage" natural em Português do Brasil (nada de "escreva uma mensagem aqui" ou texto robótico). Use as objeções do plano!
4. MATEMÁTICA COERENTE:
   - Comece o tráfego com um volume realista (ex: 10000 visitas ou 1000 leads).
   - Propague "visitors", "conversionRate" e "volume" nas setas de forma coerente com os benchmarks do plano.
   - Em cards de venda/checkout/bump/upsell, preencha "avgTicket" e "revenue" coerentes com o ticket da escada de valor.
5. COBERTURA COMPLETA:
   - NENHUM card solto/órfão.
   - Todo caminho negativo/abandono ("wa_no_reply", "pix_expired", "checkout_abandon", "no_show", "card_declined") deve ter rota de recuperação ("edgeKind": "recovery") ou saída clara ("opt_out"/"lead_lost").
   - "edgeKind": "positive" (verde), "negative" (vermelho), "recovery" (âmbar), "default" (principal).
6. FASES:
   - Use as fases do plano (cada nó com "phase" EXATAMENTE igual ao "label" de uma fase em "phases").
7. Preencha "criteria", "qaGate", "thinker" e "checklist" com inteligência real de execução.
8. Responda APENAS em Português (Brasil) com JSON válido.`;

  const architectPrompt = `PLANO ESTRATÉGICO APROVADO:
${JSON.stringify(input.strategy)}

BRIEFING ORIGINAL:
${input.brief.trim().slice(0, 20000)}
${input.funnelName ? `\nNome preferido do funil: ${input.funnelName}\n` : ''}
${brandBlock}`;

  const archInteraction = await createInteractionWithFallback(
    ai,
    {
      input: architectPrompt,
      system_instruction: architectSystem,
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
                  nodeSpec: { type: 'object' },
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
    105000,
    {
      maxOutputTokens: isInfra ? 28000 : 16384,
      hydrogenTimeoutMs: 70000,
      thinkingLevel: 'medium',
    },
  );

  const archRaw = archInteraction.output_text?.trim();
  if (!archRaw) {
    throw new Error('O Arquiteto Visual não retornou um mapa válido.');
  }
  const archOutput = JSON.parse(archRaw) as RawBuildOutput;
  const catalogMap = new Map(NODE_CATALOG.map((c) => [c.type, c]));

  const brandProducts = input.brandContext?.products ?? [];
  let normalizedNodes: FunnelNode[] = (archOutput.nodes ?? []).map((n, idx) => {
    const resolvedType: NodeTypeId = catalogMap.has(n.type as NodeTypeId)
      ? (n.type as NodeTypeId)
      : 'whatsapp_flow';
    const cat = catalogMap.get(resolvedType)!;
    const visitors = Math.max(0, Number(n.visitors ?? 0) || 0);
    const convRate = Math.max(0, Math.min(100, Number(n.conversionRate ?? cat.defaultConversionRate ?? 0) || 0));
    const labelLower = `${n.label ?? ''} ${n.subtitle ?? ''}`.toLowerCase();
    const matchedBrandProduct = brandProducts.find(
      (bp) =>
        labelLower.includes(bp.name.toLowerCase()) ||
        (n.avgTicket !== undefined && Number(n.avgTicket) === bp.avgTicket && bp.avgTicket > 0),
    );
    const hasOps = Boolean(
      n.phase || n.criteria || n.qaGate || n.thinker || n.example || (n.checklist && n.checklist.length > 0),
    );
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

    return {
      id: (n.id || `n-${idx + 1}`).trim(),
      type: resolvedType,
      category: cat.category,
      label: (n.label || cat.label).trim(),
      subtitle: n.subtitle,
      x: 0,
      y: 0,
      externalSource: 'ai_studio_architect',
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
  let normalizedEdges: FunnelEdge[] = (archOutput.edges ?? [])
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

  let normalizedZones: FunnelZone[] = (archOutput.phases ?? []).map((ph, idx) => ({
    id: ph.id || `zn-${idx + 1}`,
    label: ph.label,
    color: ph.color,
    x: idx * 450 + 40,
    y: 80,
    width: 400,
    height: 600,
  }));

  const firstLayout = cleanAndRelayoutFunnel(normalizedNodes, normalizedEdges, normalizedZones);
  normalizedNodes = firstLayout.nodes;
  normalizedEdges = firstLayout.edges;
  normalizedZones = firstLayout.zones;

  // ---- PASS B: HEAD DE CONVERSÃO / CRÍTICO (Auditoria + Auto-Correção Cirúrgica) ----
  const integrity = auditGraphIntegrity(normalizedNodes, normalizedEdges);
  const criticSystem = `Você é o **Head de Conversão e Crítico Cirúrgico** do VektorFunnel.
Revise o funil montado pelo Arquiteto Visual comparando com o Plano Estratégico aprovado.
Seja exigente de verdade — não dê 100 à toa!

SUA MISSÃO:
1. Avalie 4 pilares (0 a 100): strategy, conversionAndRecovery, copyAndMessages, visualClarity.
2. Liste problemas reais encontrados (issuesFound).
3. Emita até 6 operações cirúrgicas em "operations" para CORRIGIR os piores buracos agora mesmo:
   - Use "update_node" para turbinar copy fraca/genérica ("exactMessage"), refinar "criteria"/"qaGate" ou corrigir dados.
   - Use "add_node" quando faltar etapa crítica (ex: recuperação de Pix/no-show/silêncio, quebra de objeção, order bump/upsell, encerramento/opt-out).
   - Use "add_edge" para conectar card isolado ou dar rota de recuperação para vazamento sem saída.
   - Use "update_edge" para ajustar rótulo/tipo/taxa irrealista.
4. Use "fixesSummary" para listar em português claro as melhorias que você aplicou.
5. Liste em "remainingWarnings" 1 a 3 alertas práticos que o dono deve acompanhar quando rodar tráfego real.
6. Responda APENAS com JSON válido em Português (Brasil).`;

  const criticPrompt = `PLANO ESTRATÉGICO:
${JSON.stringify({
  title: input.strategy.title,
  businessThesis: input.strategy.businessThesis,
  coreOffer: input.strategy.coreOffer,
  avgTicketEstimate: input.strategy.avgTicketEstimate,
  objections: input.strategy.objections,
  recoveryPlan: input.strategy.recoveryPlan,
  biggestRisk: input.strategy.expectedBenchmarks.biggestRisk,
})}

PROBLEMAS ESTRUTURAIS DETECTADOS AUTOMATICAMENTE:
${integrity.issues.length > 0 ? integrity.issues.map((i) => `- ${i}`).join('\n') : '- Nenhum problema estrutural grave detectado.'}

FUNIL ATUAL:
${summarizeGraphForCritic(normalizedNodes, normalizedEdges)}

FASES EXISTENTES:
${normalizedZones.map((z) => z.label).join(' | ')}`;

  let critique: AiStudioCritiqueReport = {
    score: integrity.issues.length === 0 ? 84 : Math.max(62, 84 - integrity.issues.length * 6),
    verdict:
      integrity.issues.length === 0
        ? 'Estrutura sólida e coerente com o plano estratégico.'
        : 'Mapa funcional, mas com oportunidades de reforçar recuperação e copy.',
    pillars: {
      strategy: 85,
      conversionAndRecovery: integrity.recoveryMissingNodeIds.length === 0 ? 84 : 68,
      copyAndMessages: integrity.missingCopyNodeIds.length === 0 ? 82 : 66,
      visualClarity: integrity.orphanNodeIds.length === 0 ? 88 : 72,
    },
    issuesFound: integrity.issues,
    fixesApplied: [],
    remainingWarnings: [input.strategy.expectedBenchmarks.biggestRisk],
  };

  let autoFixesCount = 0;
  try {
    const criticInteraction = await createInteractionWithFallback(
      ai,
      {
        input: criticPrompt,
        system_instruction: criticSystem,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              score: { type: 'number' },
              verdict: { type: 'string' },
              pillars: {
                type: 'object',
                properties: {
                  strategy: { type: 'number' },
                  conversionAndRecovery: { type: 'number' },
                  copyAndMessages: { type: 'number' },
                  visualClarity: { type: 'number' },
                },
                required: ['strategy', 'conversionAndRecovery', 'copyAndMessages', 'visualClarity'],
              },
              issuesFound: { type: 'array', items: { type: 'string' } },
              fixesSummary: { type: 'array', items: { type: 'string' } },
              remainingWarnings: { type: 'array', items: { type: 'string' } },
              operations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    kind: { type: 'string', enum: ['update_node', 'add_node', 'update_edge', 'add_edge', 'add_zone'] },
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
            required: ['score', 'verdict', 'pillars', 'issuesFound', 'fixesSummary', 'remainingWarnings', 'operations'],
          },
        },
      },
      55000,
      { maxOutputTokens: 8192, hydrogenTimeoutMs: 40000, thinkingLevel: 'low' },
    );

    const criticRaw = criticInteraction.output_text?.trim();
    if (criticRaw) {
      const criticParsed = JSON.parse(criticRaw) as RawCriticOutput;
      const ops = Array.isArray(criticParsed.operations) ? criticParsed.operations.slice(0, 6) : [];
      let appliedLogs: string[] = [];

      if (ops.length > 0) {
        const tempFunnel = makeFunnelFromPayload({
          name: input.funnelName?.trim() || archOutput.name || input.strategy.title,
          description: archOutput.description || input.strategy.businessThesis,
          category: archOutput.category || input.strategy.category,
          mode: archOutput.mode || 'simulate',
          status: 'ativo',
          zones: normalizedZones,
          nodes: normalizedNodes,
          edges: normalizedEdges,
          documents: [],
        });
        const patched = applyAuditOperationsToFunnel(tempFunnel, {
          verdict: 'improvements_recommended',
          headline: criticParsed.verdict || 'Correções aplicadas',
          overallReason: criticParsed.verdict || 'Auditoria automática do Head de Conversão.',
          phaseReviews: [],
          operations: ops,
        });
        appliedLogs = patched.appliedSteps;
        const relaid = cleanAndRelayoutFunnel(
          patched.funnel.nodes,
          patched.funnel.edges,
          patched.funnel.zones ?? normalizedZones,
        );
        normalizedNodes = relaid.nodes;
        normalizedEdges = relaid.edges;
        normalizedZones = relaid.zones;
        autoFixesCount = appliedLogs.length;
      }

      critique = {
        score: Math.max(0, Math.min(100, Math.round(criticParsed.score || 82))),
        verdict: criticParsed.verdict || critique.verdict,
        pillars: {
          strategy: Math.max(0, Math.min(100, Math.round(criticParsed.pillars.strategy || 80))),
          conversionAndRecovery: Math.max(0, Math.min(100, Math.round(criticParsed.pillars.conversionAndRecovery || 80))),
          copyAndMessages: Math.max(0, Math.min(100, Math.round(criticParsed.pillars.copyAndMessages || 80))),
          visualClarity: Math.max(0, Math.min(100, Math.round(criticParsed.pillars.visualClarity || 80))),
        },
        issuesFound: criticParsed.issuesFound?.length ? criticParsed.issuesFound : integrity.issues,
        fixesApplied:
          appliedLogs.length > 0
            ? appliedLogs
            : criticParsed.fixesSummary ?? [],
        remainingWarnings: criticParsed.remainingWarnings ?? [],
      };
    }
  } catch (err) {
    console.warn('AI Studio Critic pass skipped cleanly:', err instanceof Error ? err.message : err);
  }

  const now = new Date().toISOString();
  const strategyDoc: FunnelDocumentRecord = {
    id: `doc-${crypto.randomBytes(4).toString('hex')}`,
    title: `Plano Estratégico · ${input.strategy.title}`,
    kind: 'doc',
    content: buildStrategyMarkdownDoc(input.strategy, critique),
    summary: input.strategy.businessThesis,
    appliedChanges: [
      `${normalizedNodes.length} cards criados pelo Arquiteto Visual`,
      `${normalizedZones.length} fases organizadas`,
      `Nota do Crítico de Conversão: ${critique.score}/100 (${autoFixesCount} correções automáticas)`,
    ],
    createdAt: now,
  };

  const rulesPreservedCount = countRulesPreserved(normalizedNodes);

  return {
    summary: archOutput.summary || input.strategy.businessThesis,
    focusMode: input.focusMode,
    strategy: input.strategy,
    critique,
    funnelPayload: {
      name: input.funnelName?.trim() || archOutput.name || input.strategy.title,
      description: archOutput.description || input.strategy.businessThesis,
      category: archOutput.category || input.strategy.category,
      mode: archOutput.mode || 'simulate',
      status: 'ativo',
      zones: normalizedZones,
      nodes: normalizedNodes,
      edges: normalizedEdges,
      documents: [strategyDoc],
    },
    stats: {
      nodesCount: normalizedNodes.length,
      edgesCount: normalizedEdges.length,
      zonesCount: normalizedZones.length,
      rulesPreservedCount,
      autoFixesCount,
    },
    agentTrace: [
      {
        agent: 'strategist',
        label: 'Estrategista de Negócio',
        detail: `Definiu tese, ${input.strategy.valueLadder.length} degraus de oferta e ${input.strategy.objections.length} objeções.`,
      },
      {
        agent: 'architect',
        label: 'Arquiteto Visual',
        detail: `Montou ${normalizedNodes.length} cards em ${normalizedZones.length} fases com copy e metas.`,
      },
      {
        agent: 'critic',
        label: 'Head de Conversão',
        detail:
          autoFixesCount > 0
            ? `Auditou (${critique.score}/100) e aplicou ${autoFixesCount} correções automáticas.`
            : `Auditou a estrutura e deu nota ${critique.score}/100.`,
      },
    ],
  };
}

// ============================================================================
// STEP 3: Refinamento Conversacional Cirúrgico no Preview
// ============================================================================
interface RawRefineOutput {
  explanation: string;
  changesApplied: string[];
  removeNodeIds?: string[];
  operations: CanvasAuditOperation[];
  updatedThesisNote?: string;
}

export async function runStudioRefine(input: {
  instruction: string;
  funnelPayload: AiStudioFunnelPayload;
  strategy: FunnelStrategyBlueprint;
  focusMode: AiStudioFocusMode;
  brandContext?: BrandAiContextInput;
  history?: AiStudioChatMessage[];
}): Promise<AiStudioRefineResponse> {
  const ai = getAiClient();
  const instruction = input.instruction.trim();
  if (!instruction) {
    throw new Error('Escreva o ajuste que deseja fazer no funil.');
  }

  const catalogGuide = buildFocusedCatalogGuide(input.focusMode);
  const brandBlock = formatBrandContextPrompt(input.brandContext);
  const historyBlock =
    input.history && input.history.length > 0
      ? `\nHISTÓRICO RECENTE DE AJUSTES:\n${input.history
          .slice(-6)
          .map((m) => `${m.role === 'user' ? 'Usuário' : 'IA'}: ${m.content}`)
          .join('\n')}\n`
      : '';

  const systemInstruction = `Você é o **Diretor de Funis do VektorFunnel** fazendo ajustes CIRÚRGICOS no mapa atual.
NÃO destrua o que já está bom — mexa APENAS no que o usuário pediu (e mantenha o grafo 100% conectado!).

REGRAS:
1. Para remover cards, liste os IDs em "removeNodeIds" e reconecte o fluxo com "add_edge" se necessário.
2. Para adicionar, editar copy, criar recuperação, trocar oferta ou conectar etapas, use "operations" (kinds: "add_node", "update_node", "add_edge", "update_edge", "add_zone").
3. Ao adicionar nó, escolha um tipo válido deste catálogo (ou próximo semanticamente):
${catalogGuide.slice(0, 12000)}
4. Em "explanation", responda em 2–3 frases diretas, em Português do Brasil, como sócio que acabou de aplicar a mudança e explica o impacto comercial.
5. Em "changesApplied", liste cada mudança concreta em 1 linha curta.
6. Responda APENAS com JSON válido.`;

  const prompt = `INSTRUÇÃO DO USUÁRIO:
"${instruction}"
${historyBlock}${brandBlock}
ESTRATÉGIA ATUAL:
${input.strategy.title} — ${input.strategy.businessThesis} (Ticket: R$ ${input.strategy.avgTicketEstimate})

MAPA ATUAL:
${summarizeGraphForCritic(input.funnelPayload.nodes, input.funnelPayload.edges)}

FASES:
${input.funnelPayload.zones.map((z) => z.label).join(' | ')}`;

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
            changesApplied: { type: 'array', items: { type: 'string' } },
            removeNodeIds: { type: 'array', items: { type: 'string' } },
            updatedThesisNote: { type: 'string' },
            operations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  kind: { type: 'string', enum: ['update_node', 'add_node', 'update_edge', 'add_edge', 'add_zone'] },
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
          required: ['explanation', 'changesApplied', 'operations'],
        },
      },
    },
    65000,
    { maxOutputTokens: 8192, hydrogenTimeoutMs: 45000, thinkingLevel: 'medium' },
  );

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Não consegui aplicar o ajuste agora. Tente reformular em uma frase.');
  }

  const parsed = JSON.parse(rawText) as RawRefineOutput;
  let workingNodes = [...input.funnelPayload.nodes];
  let workingEdges = [...input.funnelPayload.edges];
  const workingZones = [...input.funnelPayload.zones];
  const removedIds = new Set(parsed.removeNodeIds ?? []);

  if (removedIds.size > 0) {
    workingNodes = workingNodes.filter((n) => !removedIds.has(n.id));
    workingEdges = workingEdges.filter(
      (e) => !removedIds.has(e.source) && !removedIds.has(e.target),
    );
  }

  const tempFunnel = makeFunnelFromPayload({
    ...input.funnelPayload,
    nodes: workingNodes,
    edges: workingEdges,
    zones: workingZones,
  });

  const patched = applyAuditOperationsToFunnel(tempFunnel, {
    verdict: 'improvements_recommended',
    headline: parsed.explanation,
    overallReason: parsed.explanation,
    phaseReviews: [],
    operations: parsed.operations ?? [],
  });
  const relaid = cleanAndRelayoutFunnel(
    patched.funnel.nodes,
    patched.funnel.edges,
    patched.funnel.zones ?? workingZones,
  );

  const integrity = auditGraphIntegrity(relaid.nodes, relaid.edges);
  const score = Math.max(55, Math.min(98, 92 - integrity.issues.length * 7));
  const updatedStrategy: FunnelStrategyBlueprint = parsed.updatedThesisNote
    ? { ...input.strategy, businessThesis: parsed.updatedThesisNote }
    : input.strategy;

  const critique: AiStudioCritiqueReport = {
    score,
    verdict:
      integrity.issues.length === 0
        ? 'Funil refinado, íntegro e sem vazamentos órfãos.'
        : 'Ajuste aplicado; confira os pontos estruturais abaixo.',
    pillars: {
      strategy: Math.min(98, score + 3),
      conversionAndRecovery: integrity.recoveryMissingNodeIds.length === 0 ? Math.min(96, score + 2) : 68,
      copyAndMessages: integrity.missingCopyNodeIds.length === 0 ? Math.min(95, score + 1) : 68,
      visualClarity: integrity.orphanNodeIds.length === 0 ? Math.min(98, score + 4) : 70,
    },
    issuesFound: integrity.issues,
    fixesApplied: patched.appliedSteps.length > 0 ? patched.appliedSteps : parsed.changesApplied,
    remainingWarnings: integrity.issues.slice(0, 3),
  };

  const nextDocs = [...(input.funnelPayload.documents ?? [])];
  if (nextDocs.length > 0) {
    nextDocs[0] = {
      ...nextDocs[0],
      content: buildStrategyMarkdownDoc(updatedStrategy, critique),
      summary: updatedStrategy.businessThesis,
      appliedChanges: [
        ...(nextDocs[0].appliedChanges ?? []).slice(-4),
        `Ajuste: ${instruction.slice(0, 80)}`,
      ],
    };
  }

  return {
    explanation: parsed.explanation,
    changesApplied: parsed.changesApplied.length > 0 ? parsed.changesApplied : patched.appliedSteps,
    critique,
    strategy: updatedStrategy,
    funnelPayload: {
      ...input.funnelPayload,
      nodes: relaid.nodes,
      edges: relaid.edges,
      zones: relaid.zones,
      documents: nextDocs,
    },
    stats: {
      nodesCount: relaid.nodes.length,
      edgesCount: relaid.edges.length,
      zonesCount: relaid.zones.length,
      rulesPreservedCount: countRulesPreserved(relaid.nodes),
      autoFixesCount: patched.appliedSteps.length,
    },
  };
}
