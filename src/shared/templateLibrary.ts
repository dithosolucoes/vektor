import {
  NODE_CATALOG,
  type FunnelEdge,
  type FunnelNode,
  type NodeCategory,
  type NodeTypeId,
} from './types.ts';
import type { FunnelTemplate } from './templates.ts';
import type { FunnelBlockTemplate } from './funnelBlocks.ts';
import { WAVE1_PERPETUO_TEMPLATES } from './templatesData/wave1Perpetuo.ts';
import { WAVE2_WHATSAPP_RETENTION_TEMPLATES } from './templatesData/wave2WhatsAppRetention.ts';
import { WAVE3_LANCAMENTOS_TEMPLATES } from './templatesData/wave3Lancamentos.ts';
import { WAVE4_HIGHTICKET_TEMPLATES } from './templatesData/wave4HighTicket.ts';
import { WAVE5_ECOM_SAAS_OPS_TEMPLATES } from './templatesData/wave5EcomSaasOps.ts';
import { WAVE6_CONTINGENCIA_ENTERPRISE_TEMPLATES } from './templatesData/wave6ContingenciaEnterprise.ts';

export type TemplateObjective =
  | 'vender'
  | 'captar'
  | 'fechar_1a1'
  | 'recuperar'
  | 'reter_ltv'
  | 'lancar'
  | 'operacao';

export type TemplateTicketTier = 'low' | 'mid' | 'high' | 'b2b' | 'all';

export type TemplateComplexity = 'rapido' | 'intermediario' | 'avancado';

export type TemplateChannel =
  | 'meta_ads'
  | 'google_ads'
  | 'whatsapp'
  | 'email'
  | 'organico'
  | 'video_ads'
  | 'outbound';

export type TemplateCollectionId =
  | 'perpetuo'
  | 'whatsapp'
  | 'lancamentos'
  | 'high_ticket'
  | 'ecommerce_saas'
  | 'retencao'
  | 'operacao';

export interface TemplateMetadata {
  objective: TemplateObjective;
  ticketTier: TemplateTicketTier;
  complexity: TemplateComplexity;
  channels: TemplateChannel[];
  collection: TemplateCollectionId;
  sandboxReady: boolean;
  guardrailsSummary: string;
  suggestedScript?: string;
  highlightMetricLabel?: string;
}

export interface EnrichedFunnelTemplate extends FunnelTemplate {
  meta: TemplateMetadata;
}

export const TEMPLATE_OBJECTIVE_LABELS: Record<TemplateObjective, string> = {
  vender: 'Vender direto',
  captar: 'Captar leads',
  fechar_1a1: 'Fechar no 1:1',
  recuperar: 'Recuperar dinheiro',
  reter_ltv: 'Reter / LTV',
  lancar: 'Lançar',
  operacao: 'Operação interna',
};

export const TEMPLATE_TICKET_LABELS: Record<TemplateTicketTier, string> = {
  low: 'Low-ticket (até R$ 97)',
  mid: 'Mid-ticket (R$ 97–997)',
  high: 'High-ticket (R$ 2k+)',
  b2b: 'B2B / Consultivo',
  all: 'Qualquer ticket',
};

export const TEMPLATE_COMPLEXITY_LABELS: Record<TemplateComplexity, string> = {
  rapido: 'Rápido',
  intermediario: 'Intermediário',
  avancado: 'Avançado',
};

export const TEMPLATE_CHANNEL_LABELS: Record<TemplateChannel, string> = {
  meta_ads: 'Meta Ads',
  google_ads: 'Google Ads',
  whatsapp: 'WhatsApp',
  email: 'E-mail',
  organico: 'Orgânico / Social',
  video_ads: 'TikTok / YouTube',
  outbound: 'Outbound / B2B',
};

export const TEMPLATE_COLLECTION_LABELS: Record<TemplateCollectionId, string> = {
  perpetuo: 'Perpétuo & Venda Direta',
  whatsapp: 'WhatsApp & Social Selling',
  lancamentos: 'Lançamentos',
  high_ticket: 'High-Ticket, B2B & Locais',
  ecommerce_saas: 'E-commerce, Assinatura & SaaS',
  retencao: 'Recuperação, Retenção & LTV',
  operacao: 'Operação Interna & Agências',
};

const NODE_CATEGORY_MAP = new Map<NodeTypeId, NodeCategory>(
  NODE_CATALOG.map((item) => [item.type, item.category]),
);

export const ALL_FUNNEL_TEMPLATES: EnrichedFunnelTemplate[] = [
  ...WAVE1_PERPETUO_TEMPLATES,
  ...WAVE2_WHATSAPP_RETENTION_TEMPLATES,
  ...WAVE6_CONTINGENCIA_ENTERPRISE_TEMPLATES,
  ...WAVE3_LANCAMENTOS_TEMPLATES,
  ...WAVE4_HIGHTICKET_TEMPLATES,
  ...WAVE5_ECOM_SAAS_OPS_TEMPLATES,
];

export function createZeroedTemplateCopy(tpl: FunnelTemplate): FunnelTemplate {
  return {
    ...tpl,
    nodes: tpl.nodes.map((n) => ({
      ...n,
      metrics: {
        ...n.metrics,
        visitors: 0,
        conversions: 0,
        cost: 0,
        revenue: 0,
      },
    })),
    edges: tpl.edges.map((e) => ({
      ...e,
      volume: 0,
    })),
  };
}

export function blockTemplateToFunnelTemplate(block: FunnelBlockTemplate): FunnelTemplate {
  const nodes: FunnelNode[] = block.nodes.map((bn, idx) => {
    const cat = NODE_CATEGORY_MAP.get(bn.type) ?? 'action';
    return {
      id: `bnode-${idx + 1}`,
      type: bn.type,
      category: cat,
      label: bn.label,
      subtitle: bn.subtitle,
      x: 80 + bn.dx,
      y: 80 + bn.dy,
      metrics: {
        visitors: 0,
        conversions: 0,
        conversionRate: bn.defaultConversionRate ?? 100,
        cost: 0,
        revenue: 0,
      },
      ...(bn.slaConfig ? { slaConfig: bn.slaConfig } : {}),
      ...(bn.offerState ? { offerState: bn.offerState } : {}),
    };
  });

  const keyToId = new Map<string, string>();
  block.nodes.forEach((bn, idx) => keyToId.set(bn.key, `bnode-${idx + 1}`));

  const edges: FunnelEdge[] = block.edges
    .map((be, idx) => {
      const source = keyToId.get(be.from);
      const target = keyToId.get(be.to);
      if (!source || !target) return null;
      return {
        id: `bedge-${idx + 1}`,
        source,
        target,
        label: be.label,
        conversionRate: be.conversionRate,
        volume: 0,
        edgeKind: 'default' as const,
      };
    })
    .filter((e): e is NonNullable<typeof e> => e !== null);

  return {
    id: `blk-${block.id}`,
    name: block.title,
    description: block.subtitle,
    category: 'perpetuo',
    estimatedROAS: '—',
    nodeCount: nodes.length,
    mode: 'simulate',
    nodes,
    edges,
  };
}
