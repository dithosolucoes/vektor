import type {
  AbTestDecision,
  ExecutablePlaybook,
  NetProfitSummary,
  RevenueLeakAlert,
  WhatIfProjection,
} from './executionTypes.ts';
import type { Funnel, FunnelNode } from './types.ts';

const BENCHMARK_CONVERSION_BY_CATEGORY: Record<string, number> = {
  traffic: 100,
  page: 25,
  action: 35,
  sales: 18,
  social: 15,
  milestone: 50,
};

function getAverageTicket(funnel: Funnel): number {
  let totalRev = 0;
  let totalConv = 0;
  for (const n of funnel.nodes ?? []) {
    if ((n.metrics?.revenue ?? 0) > 0 && (n.metrics?.conversions ?? 0) > 0) {
      totalRev += n.metrics.revenue;
      totalConv += n.metrics.conversions;
    }
  }
  if (totalConv > 0) return totalRev / totalConv;
  for (const n of funnel.nodes ?? []) {
    const ticket = n.metrics?.avgTicket ?? 0;
    if (ticket > 0) return ticket;
  }
  return 0;
}

export function detectRevenueLeaks(funnel: Funnel): RevenueLeakAlert[] {
  const leaks: RevenueLeakAlert[] = [];
  const pubMap = new Map<string, FunnelNode>(
    (funnel.publishedSnapshot?.nodes ?? []).map((n) => [n.id, n]),
  );
  const avgTicket = getAverageTicket(funnel);

  for (const node of funnel.nodes ?? []) {
    const visitors = node.metrics?.visitors ?? 0;
    const currentRate = node.metrics?.conversionRate ?? 0;
    if (visitors < 10) continue;

    const pubNode = pubMap.get(node.id);
    const baseline =
      pubNode && (pubNode.metrics?.conversionRate ?? 0) > 0
        ? pubNode.metrics.conversionRate
        : BENCHMARK_CONVERSION_BY_CATEGORY[node.category] ?? 20;

    if (baseline <= 0 || currentRate >= baseline * 0.8) continue;
    const dropPct = Number((((baseline - currentRate) / baseline) * 100).toFixed(1));
    if (dropPct < 20) continue;

    const missingConversions = Math.max(0, Math.round(visitors * ((baseline - currentRate) / 100)));
    const estimatedLostBRL = Math.round(missingConversions * (avgTicket > 0 ? avgTicket : 0));
    const isCheckoutOrPix =
      node.type.includes('checkout') ||
      node.type.includes('pix') ||
      node.type.includes('card') ||
      node.category === 'sales';

    leaks.push({
      id: `leak-${funnel.id}-${node.id}`,
      funnelId: funnel.id,
      funnelName: funnel.name,
      nodeId: node.id,
      nodeLabel: node.label,
      severity: dropPct >= 40 || estimatedLostBRL >= 3000 ? 'critical' : 'warning',
      currentRatePct: Number(currentRate.toFixed(1)),
      expectedRatePct: Number(baseline.toFixed(1)),
      dropPct,
      estimatedLostBRL,
      reason: pubNode
        ? `Queda de ${dropPct}% frente à versão publicada (${baseline.toFixed(1)}% → ${currentRate.toFixed(1)}%).`
        : `Abaixo da referência da etapa (${currentRate.toFixed(1)}% vs ${baseline.toFixed(1)}%).`,
      recommendedAction: isCheckoutOrPix
        ? 'Ativar recuperação automática (Pix / abandono) no Sandbox'
        : 'Testar nova copy/oferta e revisar página de destino',
      recommendedActionKind: isCheckoutOrPix ? 'send_whatsapp_recovery' : 'pause_campaign_alert',
    });
  }

  return leaks.sort((a, b) => b.estimatedLostBRL - a.estimatedLostBRL || b.dropPct - a.dropPct);
}

export function computeNetProfitSummary(
  funnel: Funnel,
  opts?: {
    platformFeePct?: number;
    refundRatePct?: number;
    dispatchCostPerUnitBRL?: number;
    aiCostBRL?: number;
  },
): NetProfitSummary {
  const feePct = opts?.platformFeePct ?? 6.5;
  const refundPct = opts?.refundRatePct ?? 4;
  const dispatchUnit = opts?.dispatchCostPerUnitBRL ?? 0.12;
  const aiCostBRL = Number((opts?.aiCostBRL ?? 0).toFixed(2));

  let grossRevenueBRL = 0;
  let adSpendBRL = 0;
  let actionVolume = 0;

  for (const n of funnel.nodes ?? []) {
    grossRevenueBRL += Math.max(0, Number(n.metrics?.revenue ?? 0));
    adSpendBRL += Math.max(0, Number(n.metrics?.cost ?? 0));
    if (n.category === 'action') {
      actionVolume += Math.max(0, Number(n.metrics?.visitors ?? 0));
    }
  }

  const platformFeesBRL = Number(((grossRevenueBRL * feePct) / 100).toFixed(2));
  const refundsBRL = Number(((grossRevenueBRL * refundPct) / 100).toFixed(2));
  const dispatchCostBRL = Number((actionVolume * dispatchUnit).toFixed(2));
  const totalCostsBRL = Number(
    (adSpendBRL + platformFeesBRL + refundsBRL + dispatchCostBRL + aiCostBRL).toFixed(2),
  );
  const netProfitBRL = Number((grossRevenueBRL - totalCostsBRL).toFixed(2));
  const realRoas = adSpendBRL > 0 ? Number((netProfitBRL / adSpendBRL).toFixed(2)) : 0;
  const netMarginPct =
    grossRevenueBRL > 0 ? Number(((netProfitBRL / grossRevenueBRL) * 100).toFixed(1)) : 0;

  return {
    grossRevenueBRL: Number(grossRevenueBRL.toFixed(2)),
    adSpendBRL: Number(adSpendBRL.toFixed(2)),
    platformFeesBRL,
    refundsBRL,
    dispatchCostBRL,
    aiCostBRL,
    totalCostsBRL,
    netProfitBRL,
    realRoas,
    netMarginPct,
  };
}

export function projectWhatIfScenario(
  funnel: Funnel,
  input: { days: number; spendMultiplier: number; conversionLiftPct: number },
): WhatIfProjection {
  const days = Math.max(1, Math.min(365, Math.round(input.days)));
  const spendMultiplier = Math.max(0.2, Math.min(10, Number(input.spendMultiplier) || 1));
  const conversionLiftPct = Math.max(-50, Math.min(200, Number(input.conversionLiftPct) || 0));

  const current = computeNetProfitSummary(funnel);
  const periodScale = days / 30;
  const baselineRevenueBRL = Number((current.grossRevenueBRL * periodScale).toFixed(2));
  const baselineNetBRL = Number((current.netProfitBRL * periodScale).toFixed(2));

  const projectedSpendBRL = Number((current.adSpendBRL * periodScale * spendMultiplier).toFixed(2));
  const revenueFactor = spendMultiplier * (1 + conversionLiftPct / 100);
  const projectedRevenueBRL = Number((baselineRevenueBRL * revenueFactor).toFixed(2));
  const variableFees =
    (current.platformFeesBRL + current.refundsBRL) * periodScale * revenueFactor;
  const dispatchAndAi =
    (current.dispatchCostBRL * spendMultiplier + current.aiCostBRL) * periodScale;
  const projectedNetBRL = Number(
    (projectedRevenueBRL - projectedSpendBRL - variableFees - dispatchAndAi).toFixed(2),
  );

  return {
    days,
    spendMultiplier,
    conversionLiftPct,
    baselineRevenueBRL,
    baselineNetBRL,
    projectedRevenueBRL,
    projectedSpendBRL,
    projectedNetBRL,
    deltaNetBRL: Number((projectedNetBRL - baselineNetBRL).toFixed(2)),
  };
}

function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return sign * y;
}

function normalCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

export function evaluateAbTestWinner(input: {
  variationId: string;
  name: string;
  visitorsA: number;
  conversionsA: number;
  visitorsB: number;
  conversionsB: number;
}): AbTestDecision {
  const nA = Math.max(0, input.visitorsA);
  const cA = Math.max(0, Math.min(nA, input.conversionsA));
  const nB = Math.max(0, input.visitorsB);
  const cB = Math.max(0, Math.min(nB, input.conversionsB));

  const pA = nA > 0 ? cA / nA : 0;
  const pB = nB > 0 ? cB / nB : 0;
  const liftPct = pA > 0 ? Number((((pB - pA) / pA) * 100).toFixed(1)) : 0;

  if (nA < 30 || nB < 30) {
    return {
      variationId: input.variationId,
      name: input.name,
      rateControlPct: Number((pA * 100).toFixed(2)),
      rateVariationPct: Number((pB * 100).toFixed(2)),
      liftPct,
      zScore: 0,
      pValue: 1,
      confidencePct: 0,
      winner: 'inconclusive',
    };
  }

  const pooled = (cA + cB) / (nA + nB);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / nA + 1 / nB));
  const z = se > 0 ? (pB - pA) / se : 0;
  const pValue = Math.max(0, Math.min(1, 2 * (1 - normalCdf(Math.abs(z)))));
  const confidencePct = Number(((1 - pValue) * 100).toFixed(1));
  const winner =
    confidencePct >= 95 ? (pB > pA ? 'variation' : pA > pB ? 'control' : 'inconclusive') : 'inconclusive';

  return {
    variationId: input.variationId,
    name: input.name,
    rateControlPct: Number((pA * 100).toFixed(2)),
    rateVariationPct: Number((pB * 100).toFixed(2)),
    liftPct,
    zScore: Number(z.toFixed(2)),
    pValue: Number(pValue.toFixed(4)),
    confidencePct,
    winner,
  };
}

export const EXECUTABLE_PLAYBOOKS: ExecutablePlaybook[] = [
  {
    id: 'pb-pix-recovery',
    title: 'Recuperação de Pix Vencido',
    subtitle: 'Aborda quem gerou Pix e não pagou dentro de horário comercial com trava LGPD.',
    category: 'recovery',
    estimatedImpactLabel: '+12% a +22% em vendas recuperadas',
    actionKind: 'send_whatsapp_recovery',
    recommendedMode: 'approve',
    messageTemplate:
      'Oi {{nome}}, vi que seu pedido ficou reservado com o Pix pendente. Quer que eu gere um novo código rápido para garantir sua vaga?',
    scriptCode: `// Executa no Sandbox isolado (sem acesso a chaves/rede)
const elegiveis = leads.filter(l => !l.optOut);
const valorTotal = elegiveis.reduce((s, l) => s + (Number(l.value) || 0), 0);
log('Leads elegíveis para recuperação Pix: ' + elegiveis.length);
return { elegiveis: elegiveis.length, valorEmMesaBRL: Math.round(valorTotal) };`,
    guardrails: {
      maxPerDay: 150,
      maxPerHour: 30,
      maxDailyBudgetBRL: 120,
      allowedStartHour: 8,
      allowedEndHour: 20,
      weekdaysOnly: false,
      respectLgpdOptOut: true,
    },
    checklist: [
      'Conferir janela de 15–45 min após emissão do Pix',
      'Validar link de pagamento atualizado',
      'Manter respeito obrigatório a opt-out/LGPD',
    ],
  },
  {
    id: 'pb-checkout-abandon',
    title: 'Resgate de Abandono de Checkout',
    subtitle: 'Sequência segura para recuperar quem saiu do checkout antes de concluir.',
    category: 'recovery',
    estimatedImpactLabel: '+8% a +16% de conversão no checkout',
    actionKind: 'send_whatsapp_recovery',
    recommendedMode: 'simulate',
    messageTemplate:
      'Olá {{nome}}, notei que você começou sua inscrição mas parou no pagamento. Ficou alguma dúvida ou problema técnico que eu possa resolver?',
    scriptCode: `const quentes = leads.filter(l => !l.optOut && (Number(l.value) || 0) > 0);
log('Checkouts abandonados com valor mapeado: ' + quentes.length);
return { alvo: quentes.length, prioridade: quentes.length > 10 ? 'alta' : 'normal' };`,
    guardrails: {
      maxPerDay: 200,
      maxPerHour: 35,
      maxDailyBudgetBRL: 150,
      allowedStartHour: 9,
      allowedEndHour: 20,
      weekdaysOnly: false,
      respectLgpdOptOut: true,
    },
    checklist: [
      'Testar no Sandbox antes de ativar aprovação',
      'Confirmar que clientes já pagos não entram no lote',
    ],
  },
  {
    id: 'pb-hot-sla',
    title: 'Cobrança Automática de SLA (Fila Quente)',
    subtitle: 'Escala leads quentes sem resposta rápida para o líder comercial.',
    category: 'sales_sla',
    estimatedImpactLabel: 'Reduz tempo de 1ª resposta em até 60%',
    actionKind: 'sla_escalation',
    recommendedMode: 'auto',
    messageTemplate: 'Alerta SLA: lead {{nome}} aguardando retorno acima do tempo limite.',
    scriptCode: `const parados = leads.filter(l => !l.optOut);
log('Leads analisados para SLA: ' + parados.length);
return { escalar: parados.length };`,
    guardrails: {
      maxPerDay: 300,
      maxPerHour: 60,
      maxDailyBudgetBRL: 50,
      allowedStartHour: 8,
      allowedEndHour: 21,
      weekdaysOnly: true,
      respectLgpdOptOut: true,
    },
    checklist: [
      'Definir responsável da fila quente',
      'Configurar ALERT_WEBHOOK_URL para Slack/WhatsApp',
    ],
  },
  {
    id: 'pb-guard-spend',
    title: 'Trava de Queima de Verba (Sangramento)',
    subtitle: 'Dispara alerta crítico se conversão despencar abaixo do limite da etapa.',
    category: 'safety',
    estimatedImpactLabel: 'Evita desperdício de mídia em páginas quebradas',
    actionKind: 'pause_campaign_alert',
    recommendedMode: 'approve',
    messageTemplate: 'Alerta crítico: queda brusca detectada na etapa {{etapa}}.',
    scriptCode: `const conv = Number(node.conversionRate || 0);
const alerta = conv < 10 && Number(node.visitors || 0) >= 20;
log('Taxa atual: ' + conv + '% · Alerta: ' + (alerta ? 'SIM' : 'NÃO'));
return { alerta, taxaAtualPct: conv };`,
    guardrails: {
      maxPerDay: 20,
      maxPerHour: 5,
      maxDailyBudgetBRL: 500,
      allowedStartHour: 0,
      allowedEndHour: 23,
      weekdaysOnly: false,
      respectLgpdOptOut: true,
    },
    checklist: [
      'Definir taxa mínima aceitável para a etapa',
      'Aprovar ação manual antes de pausar tráfego',
    ],
  },
];

export function buildExecutiveReportMarkdown(funnel: Funnel): string {
  const profit = computeNetProfitSummary(funnel);
  const leaks = detectRevenueLeaks(funnel).slice(0, 3);
  const lines = [
    `# Relatório Executivo — ${funnel.name}`,
    `Data: ${new Date().toLocaleDateString('pt-BR')}`,
    '',
    '## Resultado Financeiro',
    `- Receita bruta: R$ ${profit.grossRevenueBRL.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
    `- Mídia (anúncios): R$ ${profit.adSpendBRL.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
    `- Taxas + reembolsos + disparos: R$ ${(profit.platformFeesBRL + profit.refundsBRL + profit.dispatchCostBRL + profit.aiCostBRL).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
    `- **Lucro líquido estimado:** R$ ${profit.netProfitBRL.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} (${profit.netMarginPct}% margem · ROAS líquido ${profit.realRoas}x)`,
    '',
    '## Principais Pontos de Atenção',
  ];

  if (leaks.length === 0) {
    lines.push('- Nenhum sangramento crítico detectado nas etapas atuais.');
  } else {
    for (const l of leaks) {
      lines.push(
        `- **${l.nodeLabel}**: queda de ${l.dropPct}% (${l.currentRatePct}% vs ${l.expectedRatePct}%) — perda estimada R$ ${l.estimatedLostBRL.toLocaleString('pt-BR')}. Ação: ${l.recommendedAction}.`,
      );
    }
  }
  return lines.join('\n');
}
