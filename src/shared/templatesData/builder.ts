import {
  NODE_CATALOG,
  type FunnelCategory,
  type FunnelEdge,
  type FunnelNode,
  type FunnelZone,
  type NodeCategory,
  type NodeCreativeItem,
  type NodeScriptItem,
  type NodeTestHistoryItem,
  type NodeTypeId,
} from '../types.ts';
import type { EnrichedFunnelTemplate, TemplateMetadata } from '../templateLibrary.ts';

const NODE_CATEGORY_MAP = new Map<NodeTypeId, NodeCategory>(
  NODE_CATALOG.map((item) => [item.type, item.category]),
);

export interface BlueprintNodeInput {
  id: string;
  type: NodeTypeId;
  label: string;
  subtitle?: string;
  col: number;
  row: number;
  visitors?: number;
  conversions?: number;
  conversionRate?: number;
  cost?: number;
  revenue?: number;
  avgTicket?: number;
  openRate?: number;
  clickRate?: number;
  deliveryRate?: number;
  optOutRate?: number;
  utmSource?: string;
  utmCampaign?: string;
  cpc?: number;
  ctr?: number;
  emailSubject?: string;
  delayHours?: number;
  waMessage?: string;
  waCondition?: string;
  waOwner?: string;
  waDeadlineHours?: number;
  waNextStep?: string;
  phase?: string;
  criteria?: string;
  qaGate?: string;
  thinker?: string;
  example?: string;
  checklist?: string[];
  slaMinutes?: number;
  slaOwner?: string;
  slaScript?: string;
  notes?: string;
  hook?: string;
  creativeFormat?: NodeCreativeItem['format'];
  creativeName?: string;
  scriptTitle?: string;
  scriptChannel?: NodeScriptItem['channel'];
  scriptBody?: string;
  abHypothesis?: string;
}

export interface BlueprintEdgeInput {
  from: string;
  to: string;
  label?: string;
  rate: number;
  vol: number;
  kind?: FunnelEdge['edgeKind'];
}

export interface BlueprintZoneInput {
  label: string;
  color: FunnelZone['color'];
  colStart: number;
  colEnd: number;
  rowStart: number;
  rowEnd: number;
}

export interface BlueprintSpec {
  id: string;
  name: string;
  description: string;
  category: FunnelCategory;
  estimatedROAS: string;
  meta: TemplateMetadata;
  zones: BlueprintZoneInput[];
  nodes: BlueprintNodeInput[];
  edges: BlueprintEdgeInput[];
}

const STAMP = '2026-01-15T12:00:00.000Z';

export function buildBlueprintTemplate(spec: BlueprintSpec): EnrichedFunnelTemplate {
  const COL_W = 325;
  const ROW_H = 210;
  const BASE_X = 70;
  const BASE_Y = 85;

  const nodes: FunnelNode[] = spec.nodes.map((n) => {
    const category = NODE_CATEGORY_MAP.get(n.type) ?? 'action';
    const visitors = n.visitors ?? 0;
    const rate = n.conversionRate ?? 100;
    const conversions =
      n.conversions !== undefined ? n.conversions : Math.round((visitors * rate) / 100);

    const hasTraffic =
      n.utmSource !== undefined || n.utmCampaign !== undefined || n.cpc !== undefined || n.ctr !== undefined;
    const hasOps =
      n.phase || n.criteria || n.qaGate || n.thinker || n.example || (n.checklist && n.checklist.length > 0);
    const hasDossier = Boolean(n.notes || n.hook || n.scriptBody || n.abHypothesis);

    const creatives: NodeCreativeItem[] = n.hook
      ? [
          {
            id: `${spec.id}-${n.id}-cr1`,
            name: n.creativeName || `Criativo Principal — ${n.label}`,
            hook: n.hook,
            format: n.creativeFormat ?? 'video',
            status: 'ativo',
            ctr: n.ctr,
          },
        ]
      : [];

    const scripts: NodeScriptItem[] = n.scriptBody
      ? [
          {
            id: `${spec.id}-${n.id}-sc1`,
            title: n.scriptTitle || `Script — ${n.label}`,
            channel: n.scriptChannel ?? (category === 'sales' ? 'closer' : 'whatsapp'),
            content: n.scriptBody,
          },
        ]
      : [];

    const testHistory: NodeTestHistoryItem[] = n.abHypothesis
      ? [
          {
            id: `${spec.id}-${n.id}-ab1`,
            hypothesis: n.abHypothesis,
            variantA: 'Controle atual',
            variantB: 'Variante proposta',
            result: 'em_teste',
            metricDelta: 'Aguardando volume',
            decidedAt: STAMP,
          },
        ]
      : [];

    return {
      id: n.id,
      type: n.type,
      category,
      label: n.label,
      subtitle: n.subtitle,
      x: BASE_X + n.col * COL_W,
      y: BASE_Y + n.row * ROW_H,
      metrics: {
        visitors,
        conversions,
        conversionRate: rate,
        cost: n.cost ?? 0,
        revenue: n.revenue ?? 0,
        ...(n.avgTicket !== undefined ? { avgTicket: n.avgTicket } : {}),
        ...(n.openRate !== undefined ? { openRate: n.openRate } : {}),
        ...(n.clickRate !== undefined ? { clickRate: n.clickRate } : {}),
        ...(n.deliveryRate !== undefined ? { deliveryRate: n.deliveryRate } : {}),
        ...(n.optOutRate !== undefined ? { optOutRate: n.optOutRate } : {}),
      },
      ...(hasTraffic
        ? {
            trafficConfig: {
              ...(n.utmSource ? { utmSource: n.utmSource } : {}),
              ...(n.utmCampaign ? { utmCampaign: n.utmCampaign } : {}),
              ...(n.cpc !== undefined ? { cpc: n.cpc } : {}),
              ...(n.ctr !== undefined ? { ctr: n.ctr } : {}),
            },
          }
        : {}),
      ...(n.emailSubject || n.delayHours !== undefined
        ? {
            themeConfig: {
              ...(n.emailSubject ? { emailSubject: n.emailSubject } : {}),
              ...(n.delayHours !== undefined ? { delayHours: n.delayHours } : {}),
            },
          }
        : {}),
      ...(n.waMessage
        ? {
            whatsappConfig: {
              exactMessage: n.waMessage,
              customerCondition: n.waCondition ?? 'Lead elegível sem opt-out LGPD',
              owner: n.waOwner ?? 'Equipe Comercial / Recuperação',
              window24hActive: true,
              followUpDeadlineHours: n.waDeadlineHours ?? 2,
              nextStep: n.waNextStep ?? 'Conduzir para fechamento ou registrar motivo',
            },
          }
        : {}),
      ...(hasOps
        ? {
            opsRules: {
              ...(n.phase ? { phase: n.phase } : {}),
              ...(n.criteria ? { criteria: n.criteria } : {}),
              ...(n.qaGate ? { qaGate: n.qaGate } : {}),
              ...(n.thinker ? { thinker: n.thinker } : {}),
              ...(n.example ? { example: n.example } : {}),
              ...(n.checklist ? { checklist: n.checklist } : {}),
            },
          }
        : {}),
      ...(n.slaMinutes
        ? {
            slaConfig: {
              maxMinutes: n.slaMinutes,
              alertEnabled: true,
              owner: n.slaOwner ?? 'Time Comercial',
              advanceCriteria: n.criteria,
              playbookScript: n.slaScript,
            },
          }
        : {}),
      ...(hasDossier
        ? {
            dossier: {
              creatives,
              scripts,
              testHistory,
              ...(n.notes ? { notes: n.notes } : {}),
              updatedAt: STAMP,
            },
          }
        : {}),
    };
  });

  const edges: FunnelEdge[] = spec.edges.map((e, idx) => ({
    id: `${spec.id}-e${idx + 1}`,
    source: e.from,
    target: e.to,
    label: e.label,
    conversionRate: e.rate,
    volume: e.vol,
    edgeKind: e.kind ?? 'default',
  }));

  const zones: FunnelZone[] = spec.zones.map((z, idx) => ({
    id: `${spec.id}-z${idx + 1}`,
    label: z.label,
    color: z.color,
    x: BASE_X + z.colStart * COL_W - 28,
    y: BASE_Y + z.rowStart * ROW_H - 48,
    width: (z.colEnd - z.colStart + 1) * COL_W - 18,
    height: (z.rowEnd - z.rowStart + 1) * ROW_H + 14,
  }));

  return {
    id: spec.id,
    name: spec.name,
    description: spec.description,
    category: spec.category,
    estimatedROAS: spec.estimatedROAS,
    nodeCount: nodes.length,
    mode: 'simulate',
    zones,
    nodes,
    edges,
    meta: spec.meta,
  };
}
