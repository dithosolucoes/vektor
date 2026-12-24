import {
  buildWaterfallSteps,
  computeAbTestSignificance,
  computeBottleneckRevenueImpact,
  computeChannelBreakdown,
  computeFunnelKPIs,
  computeSmartEdgeGeometry,
  computeUnitEconomics,
  getNodeDefaultDimensions,
  type BottleneckLever,
  type ChannelBreakdownItem,
  type FunnelSummaryKPIs,
  type UnitEconomicsSummary,
  type WaterfallStep,
} from './funnelMath.ts';
import { collectDescendantSubfunnels } from './fractalFunnel.ts';
import {
  computeNodeConfidenceCounts,
  type ExecutiveConfidenceCounts,
} from './executiveBrief.ts';
import {
  BRAIN_ITEM_KIND_LABELS,
  BRAIN_ITEM_STATUS_LABELS,
  BRAIN_TASK_STATUS_LABELS,
  pluralizePt,
  type BrainItem,
  type BrainTask,
} from './brainTypes.ts';
import {
  NODE_CONFIDENCE_LABELS,
  VALUE_LADDER_ROLE_LABELS,
  type BrandRecord,
  type Funnel,
  type FunnelCategory,
  type FunnelExecutiveBrief,
  type FunnelNode,
  type NodeCategory,
  type NodeConfidenceLevel,
  type ProductRecord,
} from './types.ts';

export type ReportObjectiveType = 'revenue' | 'lead_gen' | 'nurture';
export type ReportHealthStatus = 'healthy' | 'attention' | 'critical';

export interface ReportKpiCard {
  label: string;
  value: string;
  helper: string;
  tone: 'default' | 'positive' | 'warning' | 'danger';
}

export interface ReportLayerItem {
  key: 'primary' | 'recovery' | 'expansion';
  label: string;
  volume: number;
  revenue: number;
  sharePct: number;
  description: string;
}

export interface ReportAlertItem {
  id: string;
  severity: 'warning' | 'critical' | 'info';
  title: string;
  detail: string;
}

export interface ReportExperimentItem {
  id: string;
  name: string;
  hypothesis: string;
  isActive: boolean;
  hasStats: boolean;
  confidencePct: number;
  sampleProgressPct: number;
  rateA: number;
  rateB: number;
  relativeLiftPct: number;
  winner: 'A' | 'B' | 'inconclusive';
  canStop: boolean;
  stoppingRuleMessage: string;
  projectedRevenueDelta: number;
}

export interface ReportBrainNote {
  id: string;
  kindLabel: string;
  statusLabel: string;
  title: string;
  summary: string;
  updatedAt: string;
}

export interface ReportTaskSummary {
  id: string;
  title: string;
  statusLabel: string;
  assigneeName: string;
  dueDate: string;
  priority: string;
}

export interface ReportNodeDetail {
  id: string;
  label: string;
  category: NodeCategory;
  categoryLabel: string;
  type: FunnelNode['type'];
  visitors: number;
  conversions: number;
  conversionRate: number;
  revenue: number;
  cost: number;
  productName?: string;
  productRoleLabel?: string;
  productTicket?: number;
  pageUrl?: string;
  creatives: Array<{ id: string; name: string; hook: string }>;
  scripts: Array<{ id: string; title: string; content: string }>;
  testsCount: number;
  confidence?: NodeConfidenceLevel;
  confidenceLabel?: string;
  confidenceNote?: string;
  brainNotes: ReportBrainNote[];
  tasks: ReportTaskSummary[];
}

export interface ReportDiagramZone {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

export interface ReportDiagramNode {
  id: string;
  label: string;
  subtitle: string;
  category: NodeCategory;
  type: FunnelNode['type'];
  x: number;
  y: number;
  width: number;
  height: number;
  visitors: number;
  conversionRate: number;
  revenue: number;
  cost: number;
  productName?: string;
}

export interface ReportDiagramEdge {
  id: string;
  source: string;
  target: string;
  kind: 'default' | 'positive' | 'negative' | 'recovery';
  label: string;
  conversionRate: number;
  volume: number;
  pathD: string;
  midX: number;
  midY: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
}

export interface ReportDiagramScene {
  bounds: { minX: number; minY: number; width: number; height: number };
  zones: ReportDiagramZone[];
  nodes: ReportDiagramNode[];
  edges: ReportDiagramEdge[];
}

export interface PresentationBlueprintReport {
  generatedAt: string;
  funnelId: string;
  funnelName: string;
  funnelDescription: string;
  brandName?: string;
  categoryLabel: string;
  objectiveType: ReportObjectiveType;
  objectiveLabel: string;
  currency: 'BRL' | 'USD';

  // Block 1: Context & Trust
  context: {
    versionLabel: string;
    modeLabel: string;
    statusLabel: string;
    updatedAtLabel: string;
    attributionCoveragePct: number | null;
    totalEvents: number;
    dedupedEvents: number;
    lateEvents: number;
    unattributedEvents: number;
    hasPiiExposed: false;
  };

  // Block 2: Executive Verdict
  verdict: {
    health: ReportHealthStatus;
    healthLabel: string;
    healthReason: string;
    narrativeLines: string[];
  };

  // Block 3: Adaptive Scorecard
  kpis: FunnelSummaryKPIs;
  scorecard: ReportKpiCard[];

  // Block 4: Waterfall & Layers (Primary / Recovery / Expansion)
  waterfall: WaterfallStep[];
  layers: ReportLayerItem[];

  // Block 5: Origin Breakdown
  channels: ChannelBreakdownItem[];

  // Block 6: Top 3 Levers & Operational Alerts
  levers: BottleneckLever[];
  alerts: ReportAlertItem[];

  // Block 7: Structure Economics & Capacity
  unitEconomics: UnitEconomicsSummary;
  capacity: {
    dailyTraffic: number;
    dailyLeads: number;
    hotLeadsCount: number;
    overdueFollowUpsCount: number;
    expiringWindowsCount: number;
    suggestedHandlers: number;
  };

  // Block 8: Evidence & Next Steps
  experiments: ReportExperimentItem[];
  decisionsAndLearnings: ReportBrainNote[];
  openTasks: ReportTaskSummary[];

  // Read-only node dossiers + full diagram geometry for PDF/HTML exports
  nodeDetails: Record<string, ReportNodeDetail>;
  diagram: ReportDiagramScene;

  // Optional executive brief & confidence summary
  hasRealData?: boolean;
  confidenceCounts?: ExecutiveConfidenceCounts;
  executiveBrief?: FunnelExecutiveBrief;

  // Optional fractal subfunnel scope
  includeSubfunnels?: boolean;
  subfunnelsCountAvailable?: number;
  subfunnels?: Array<{
    id: string;
    name: string;
    depth: number;
    ownerEntityLabel: string;
    nodesCount: number;
    edgesCount: number;
    visitors: number;
    conversions: number;
    conversionRate: number;
    cost: number;
    revenue: number;
    roas: number;
  }>;
}

const CATEGORY_LABELS: Record<FunnelCategory, string> = {
  trafego: 'Tráfego & Captação',
  disparo: 'Disparo & Conversa',
  lancamento: 'Lançamento',
  perpetuo: 'Perpétuo',
  high_ticket: 'High-Ticket / Consultivo',
  ecommerce: 'E-commerce',
};

const NODE_CATEGORY_LABELS: Record<NodeCategory, string> = {
  traffic: 'Origem',
  page: 'Página',
  action: 'Ação',
  sales: 'Conversão',
};

const EXPANSION_NODE_TYPES = new Set<string>([
  'order_bump',
  'upsell',
  'downsell',
  'subscription_mrr',
  'contract_won',
]);

const RECOVERY_NODE_TYPES = new Set<string>([
  'wa_no_reply',
  'whatsapp_flow',
  'email_resend_unopened',
  'pix_expired',
  'checkout_abandon',
]);

const RISK_NODE_TYPES = new Set<string>([
  'refund_chargeback',
  'delivery_failed',
  'opt_out',
]);

export function formatMoney(value: number, currency: 'BRL' | 'USD' = 'BRL'): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);
}

function formatDatePt(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function inferObjectiveType(funnel: Funnel, kpis: FunnelSummaryKPIs): {
  type: ReportObjectiveType;
  label: string;
} {
  if (kpis.totalRevenue > 0 || kpis.totalPurchases > 0) {
    return { type: 'revenue', label: 'Venda Direta & Receita' };
  }
  if (funnel.category === 'disparo') {
    return { type: 'nurture', label: 'Nutrição, Disparo & Retenção' };
  }
  return { type: 'lead_gen', label: 'Captação & Qualificação' };
}

function toTaskSummary(t: BrainTask): ReportTaskSummary {
  return {
    id: t.id,
    title: t.title,
    statusLabel: BRAIN_TASK_STATUS_LABELS[t.status] ?? t.status,
    assigneeName: t.assigneeName || 'Sem dono',
    dueDate: t.dueDate ? formatDatePt(t.dueDate) : 'Sem prazo',
    priority: t.priority,
  };
}

function toBrainNote(item: BrainItem): ReportBrainNote {
  return {
    id: item.id,
    kindLabel: item.customTypeLabel || BRAIN_ITEM_KIND_LABELS[item.kind] || item.kind,
    statusLabel: BRAIN_ITEM_STATUS_LABELS[item.status] || item.status,
    title: item.title,
    summary: item.summary || '',
    updatedAt: formatDatePt(item.updatedAt),
  };
}

export function buildDiagramScene(
  funnel: Funnel,
  products: ProductRecord[] = [],
): ReportDiagramScene {
  const productById = new Map(products.map((p) => [p.id, p]));
  const nodeMap = new Map(funnel.nodes.map((n) => [n.id, n]));

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const zones: ReportDiagramZone[] = (funnel.zones ?? []).map((z) => {
    minX = Math.min(minX, z.x);
    minY = Math.min(minY, z.y);
    maxX = Math.max(maxX, z.x + z.width);
    maxY = Math.max(maxY, z.y + z.height);
    return {
      id: z.id,
      label: z.label,
      x: z.x,
      y: z.y,
      width: z.width,
      height: z.height,
      color: z.color || 'slate',
    };
  });

  const nodes: ReportDiagramNode[] = (funnel.nodes ?? []).map((n) => {
    const dim = getNodeDefaultDimensions(n);
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + dim.width);
    maxY = Math.max(maxY, n.y + dim.height);
    const prod = n.productId ? productById.get(n.productId) : undefined;
    return {
      id: n.id,
      label: n.label,
      subtitle: n.subtitle || NODE_CATEGORY_LABELS[n.category] || n.category,
      category: n.category,
      type: n.type,
      x: n.x,
      y: n.y,
      width: dim.width,
      height: dim.height,
      visitors: Number(n.metrics.visitors ?? 0),
      conversionRate: Number(n.metrics.conversionRate ?? 0),
      revenue: Number(n.metrics.revenue ?? 0),
      cost: Number(n.metrics.cost ?? 0),
      productName: prod?.name,
    };
  });

  const edges: ReportDiagramEdge[] = (funnel.edges ?? [])
    .map((e) => {
      const src = nodeMap.get(e.source);
      const dst = nodeMap.get(e.target);
      if (!src || !dst) return null;
      const sSize = getNodeDefaultDimensions(src);
      const dSize = getNodeDefaultDimensions(dst);
      const geo = computeSmartEdgeGeometry(
        src,
        dst,
        sSize,
        dSize,
        e.sourcePort,
        e.targetPort,
      );
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        kind: (e.edgeKind ?? 'default') as ReportDiagramEdge['kind'],
        label: e.label || '',
        conversionRate: Number(e.conversionRate ?? 0),
        volume: Number(e.volume ?? 0),
        pathD: geo.pathD,
        midX: geo.midX,
        midY: geo.midY,
        sx: geo.x1,
        sy: geo.y1,
        tx: geo.x2,
        ty: geo.y2,
      };
    })
    .filter((item): item is ReportDiagramEdge => item !== null);

  const pad = 64;
  const bounds = Number.isFinite(minX)
    ? {
        minX: minX - pad,
        minY: minY - pad,
        width: Math.max(480, maxX - minX + pad * 2),
        height: Math.max(320, maxY - minY + pad * 2),
      }
    : { minX: 0, minY: 0, width: 1000, height: 600 };

  return { bounds, zones, nodes, edges };
}

export function buildPresentationBlueprint(params: {
  funnel: Funnel;
  brand?: BrandRecord;
  products: ProductRecord[];
  brainItems?: BrainItem[];
  brainTasks?: BrainTask[];
  allFunnels?: Funnel[];
  includeSubfunnels?: boolean;
}): PresentationBlueprintReport {
  const {
    funnel,
    brand,
    products,
    brainItems = [],
    brainTasks = [],
    allFunnels = [],
    includeSubfunnels = false,
  } = params;
  const currency = funnel.currency ?? 'BRL';
  const fmt = (v: number) => formatMoney(v, currency);

  const kpis = computeFunnelKPIs(funnel);
  const unitEconomics = computeUnitEconomics([funnel], products, 6.9);
  const levers = computeBottleneckRevenueImpact(funnel, 10).slice(0, 3);
  const channels = computeChannelBreakdown(funnel, 'proportional').slice(0, 6);
  const waterfall = buildWaterfallSteps(funnel);
  const objective = inferObjectiveType(funnel, kpis);

  // Block 1: Context & data integrity (no PII)
  const events = funnel.recentEvents ?? [];
  const totalEvents = kpis.totalRawEventsCount || events.length;
  const dedupedEvents = kpis.uniqueLeadEventsCount || events.length;
  const unattributedEvents = events.filter((e) => e.unattributed).length;
  const lateEvents = events.filter((e) => e.receivedLate).length;
  const attributionCoveragePct =
    events.length > 0
      ? Number((((events.length - unattributedEvents) / events.length) * 100).toFixed(1))
      : null;

  const versionLabel = funnel.hasUnpublishedChanges
    ? 'Alterações pendentes'
    : funnel.publishedAt
      ? 'Publicado'
      : 'Rascunho';

  const statusLabel =
    funnel.status === 'ativo'
      ? 'Ativo'
      : funnel.status === 'pausado'
        ? 'Pausado'
        : 'Rascunho';

  // Block 2: Executive verdict
  let health: ReportHealthStatus = 'healthy';
  let healthLabel = 'Saudável';
  let healthReason = 'Retorno e fluxo dentro de faixa positiva.';

  if (objective.type === 'revenue') {
    if (kpis.totalCost > 0 && kpis.roas < 1) {
      health = 'critical';
      healthLabel = 'Crítico';
      healthReason = `ROAS (${kpis.roas.toFixed(2)}x) abaixo do ponto de equilíbrio (1,00x).`;
    } else if (
      (kpis.totalCost > 0 && kpis.roas < 2) ||
      kpis.overdueFollowUpsCount > 5 ||
      kpis.expiringWindowsCount > 5
    ) {
      health = 'attention';
      healthLabel = 'Atenção';
      healthReason =
        kpis.roas < 2
          ? `Margem curta: ROAS em ${kpis.roas.toFixed(2)}x com espaço para destravar etapas.`
          : 'Existem pendências de atendimento ou janelas de contato vencendo.';
    } else {
      healthReason = `ROAS em ${kpis.roas.toFixed(2)}x e resultado líquido de ${fmt(unitEconomics.netProfit)}.`;
    }
  } else {
    if (kpis.totalTraffic === 0) {
      health = 'attention';
      healthLabel = 'Atenção';
      healthReason = 'Ainda sem volume suficiente registrado para avaliar a conversão.';
    } else if (kpis.globalConversionRate < 2) {
      health = 'attention';
      healthLabel = 'Atenção';
      healthReason = `Taxa global baixa (${kpis.globalConversionRate.toFixed(2)}%) para o volume de entrada.`;
    } else {
      healthReason = `Conversão global em ${kpis.globalConversionRate.toFixed(2)}% sobre ${kpis.totalTraffic.toLocaleString('pt-BR')} entradas.`;
    }
  }

  const topChannel = [...channels].sort((a, b) => b.visitors - a.visitors)[0];
  const bestReturnChannel = [...channels]
    .filter((c) => c.cost > 0 || c.attributedRevenue > 0)
    .sort((a, b) => b.roas - a.roas)[0];
  const mainLever = levers[0];

  const narrativeLines: string[] = [];
  if (objective.type === 'revenue') {
    narrativeLines.push(
      `De ${kpis.totalTraffic.toLocaleString('pt-BR')} entradas, ${kpis.totalPurchases.toLocaleString('pt-BR')} ${kpis.totalPurchases === 1 ? 'virou venda' : 'viraram vendas'} (${kpis.globalConversionRate.toFixed(2)}% ponta a ponta), gerando ${fmt(kpis.totalRevenue)}.`,
    );
    if (kpis.totalCost > 0) {
      narrativeLines.push(
        `Com ${fmt(kpis.totalCost)} investidos, cada R$ 1 retorna R$ ${kpis.roas.toFixed(2)} — resultado líquido estimado de ${fmt(unitEconomics.netProfit)} após taxas.`,
      );
    }
  } else {
    narrativeLines.push(
      `Entraram ${kpis.totalTraffic.toLocaleString('pt-BR')} contatos e ${kpis.totalLeads.toLocaleString('pt-BR')} avançaram como leads (${kpis.globalConversionRate.toFixed(2)}% ponta a ponta).`,
    );
    if (kpis.totalCost > 0 && kpis.cpl > 0) {
      narrativeLines.push(
        `Investimento total de ${fmt(kpis.totalCost)}, com custo médio de ${fmt(kpis.cpl)} por lead.`,
      );
    }
  }

  if (topChannel) {
    const channelNote =
      bestReturnChannel && bestReturnChannel.nodeId !== topChannel.nodeId && bestReturnChannel.roas > 0
        ? `maior volume em ${topChannel.label}, melhor retorno em ${bestReturnChannel.label} (${bestReturnChannel.roas.toFixed(2)}x)`
        : `principal origem: ${topChannel.label} (${topChannel.visitors.toLocaleString('pt-BR')} entradas)`;
    narrativeLines.push(`Distribuição de entrada: ${channelNote}.`);
  }

  if (mainLever) {
    narrativeLines.push(
      `Maior alavanca hoje: elevar "${mainLever.fromLabel} → ${mainLever.toLabel}" de ${mainLever.currentRate.toFixed(1)}% para ${mainLever.targetRate.toFixed(1)}% destrava +${fmt(mainLever.estimatedRevenueLift)}/mês.`,
    );
  }

  // Block 3: Adaptive Scorecard
  const scorecard: ReportKpiCard[] =
    objective.type === 'revenue'
      ? [
          {
            label: 'Receita Total',
            value: fmt(kpis.totalRevenue),
            helper: pluralizePt(kpis.totalPurchases, 'venda', 'vendas'),
            tone: 'default',
          },
          {
            label: 'Investimento',
            value: fmt(kpis.totalCost),
            helper: `Líq. ${fmt(unitEconomics.netProfit)}`,
            tone: unitEconomics.netProfit >= 0 ? 'positive' : 'danger',
          },
          {
            label: 'ROAS',
            value: `${kpis.roas.toFixed(2)}x`,
            helper: `Conv. ${kpis.globalConversionRate.toFixed(2)}%`,
            tone: kpis.roas >= 2 ? 'positive' : kpis.roas >= 1 ? 'warning' : 'danger',
          },
          {
            label: 'LTV / CAC',
            value: `${unitEconomics.ltvCacRatio.toFixed(2)}x`,
            helper:
              unitEconomics.paybackDays > 0
                ? `Payback ${pluralizePt(Math.round(unitEconomics.paybackDays), 'dia', 'dias')}`
                : 'Payback imediato',
            tone: unitEconomics.ltvCacRatio >= 3 ? 'positive' : 'default',
          },
          {
            label: 'Ticket / ACV',
            value: fmt(kpis.acv || unitEconomics.frontEndTicket),
            helper: `LTV ${fmt(unitEconomics.ltv)}`,
            tone: 'default',
          },
          {
            label: 'Margem Líquida',
            value: `${unitEconomics.netMarginPct.toFixed(1)}%`,
            helper: `Break-even ${fmt(unitEconomics.breakEvenCpa)}`,
            tone: unitEconomics.netMarginPct >= 20 ? 'positive' : 'warning',
          },
        ]
      : [
          {
            label: 'Entradas',
            value: kpis.totalTraffic.toLocaleString('pt-BR'),
            helper: pluralizePt(funnel.nodes.length, 'etapa', 'etapas'),
            tone: 'default',
          },
          {
            label: 'Leads / Avanços',
            value: kpis.totalLeads.toLocaleString('pt-BR'),
            helper: `Conv. ${kpis.globalConversionRate.toFixed(2)}%`,
            tone: 'positive',
          },
          {
            label: 'Investimento',
            value: fmt(kpis.totalCost),
            helper: kpis.cpl > 0 ? `CPL ${fmt(kpis.cpl)}` : 'Orgânico / Base',
            tone: 'default',
          },
          {
            label: 'Leads Quentes',
            value: kpis.hotLeadsCount.toLocaleString('pt-BR'),
            helper:
              kpis.overdueFollowUpsCount > 0
                ? pluralizePt(kpis.overdueFollowUpsCount, 'atrasado', 'atrasados')
                : 'SLA em dia',
            tone: kpis.overdueFollowUpsCount > 0 ? 'warning' : 'positive',
          },
        ];

  // Block 4: Decomposition into Primary / Recovery / Expansion
  const nodeMap = new Map(funnel.nodes.map((n) => [n.id, n]));
  const recoveryEdges = funnel.edges.filter((e) => {
    if (e.edgeKind === 'recovery') return true;
    const src = nodeMap.get(e.source);
    const tgt = nodeMap.get(e.target);
    if (!src || !tgt) return false;
    const srcIsRecovery =
      RECOVERY_NODE_TYPES.has(src.type) ||
      /recuper|abandono|follow[- ]?up|no[- ]?show/i.test(src.label);
    const tgtIsConversion =
      tgt.category === 'sales' ||
      tgt.type === 'purchase' ||
      tgt.type === 'assisted_sale' ||
      tgt.type === 'contract_won' ||
      tgt.type === 'subscription_mrr';
    return srcIsRecovery && tgtIsConversion && Number(e.volume ?? 0) > 0;
  });
  const recoveryVolume = recoveryEdges.reduce((sum, e) => sum + Number(e.volume ?? 0), 0);
  const recoveryRevenue = recoveryEdges.reduce((sum, e) => {
    const tgt = nodeMap.get(e.target);
    if (!tgt || tgt.metrics.revenue <= 0) return sum;
    const tgtCount = Math.max(1, Number(tgt.metrics.conversions || tgt.metrics.visitors || 1));
    const unitRev = Number(tgt.metrics.revenue) / tgtCount;
    const edgeVol = Number(e.volume ?? 0);
    if (edgeVol > 0) {
      return sum + Math.min(Number(tgt.metrics.revenue), unitRev * edgeVol);
    }
    return sum + Number(tgt.metrics.revenue) * Math.min(1, Number(e.conversionRate ?? 0) / 100);
  }, 0);

  const expansionNodes = funnel.nodes.filter((n) => EXPANSION_NODE_TYPES.has(n.type));
  const expansionRevenue = expansionNodes.reduce((sum, n) => sum + Number(n.metrics.revenue ?? 0), 0);
  const expansionVolume = expansionNodes.reduce(
    (sum, n) => sum + Number(n.metrics.conversions || n.metrics.visitors || 0),
    0,
  );

  const safeRecoveryRevenue = Math.min(
    Math.max(0, kpis.totalRevenue - expansionRevenue),
    recoveryRevenue,
  );
  const primaryRevenue = Math.max(0, kpis.totalRevenue - expansionRevenue - safeRecoveryRevenue);
  const primaryVolume = Math.max(0, kpis.totalPurchases || kpis.totalLeads);
  const layerBase = Math.max(
    1,
    kpis.totalRevenue > 0 ? kpis.totalRevenue : primaryVolume + recoveryVolume + expansionVolume,
  );

  const layers: ReportLayerItem[] = [
    {
      key: 'primary',
      label: 'Caminho Principal',
      volume: Math.round(primaryVolume),
      revenue: Math.round(primaryRevenue),
      sharePct: Number(
        (((kpis.totalRevenue > 0 ? primaryRevenue : primaryVolume) / layerBase) * 100).toFixed(1),
      ),
      description: 'Conversões diretas da espinha principal do funil',
    },
    {
      key: 'recovery',
      label: 'Recuperação & Follow-up',
      volume: Math.round(recoveryVolume),
      revenue: Math.round(safeRecoveryRevenue),
      sharePct: Number(
        (((kpis.totalRevenue > 0 ? safeRecoveryRevenue : recoveryVolume) / layerBase) * 100).toFixed(1),
      ),
      description:
        recoveryEdges.length > 0
          ? `${pluralizePt(recoveryEdges.length, 'rota ativa de recuperação', 'rotas ativas de recuperação')} · ${recoveryVolume.toLocaleString('pt-BR')} recuperados`
          : 'Nenhuma rota de recuperação conectada ainda',
    },
    {
      key: 'expansion',
      label: 'Expansão & Esteira',
      volume: Math.round(expansionVolume),
      revenue: Math.round(expansionRevenue),
      sharePct: Number(
        (((kpis.totalRevenue > 0 ? expansionRevenue : expansionVolume) / layerBase) * 100).toFixed(1),
      ),
      description:
        expansionNodes.length > 0
          ? pluralizePt(expansionNodes.length, 'oferta complementar', 'ofertas complementares')
          : 'Sem order bump, upsell ou recorrência no mapa',
    },
  ];

  // Block 6: Real operational alerts (no fake telemetry)
  const alerts: ReportAlertItem[] = [];
  if (kpis.totalCost > 0 && kpis.roas < 1) {
    alerts.push({
      id: 'alert-roas',
      severity: 'critical',
      title: 'Retorno abaixo do ponto de equilíbrio',
      detail: `ROAS atual em ${kpis.roas.toFixed(2)}x com custo acima da receita bruta.`,
    });
  }
  if (kpis.expiringWindowsCount > 0) {
    alerts.push({
      id: 'alert-window',
      severity: 'warning',
      title: 'Janelas de atendimento vencendo',
      detail: `${pluralizePt(kpis.expiringWindowsCount, 'contato quente exige', 'contatos quentes exigem')} resposta antes do vencimento da janela.`,
    });
  }
  if (kpis.overdueFollowUpsCount > 0) {
    alerts.push({
      id: 'alert-overdue',
      severity: 'warning',
      title: 'Follow-ups em atraso',
      detail: `${pluralizePt(kpis.overdueFollowUpsCount, 'acompanhamento pendente', 'acompanhamentos pendentes')} acima do prazo.`,
    });
  }
  for (const n of funnel.nodes) {
    if (RISK_NODE_TYPES.has(n.type) && (n.metrics.visitors > 0 || n.metrics.revenue > 0)) {
      alerts.push({
        id: `alert-node-${n.id}`,
        severity: n.type === 'refund_chargeback' ? 'warning' : 'info',
        title: n.label,
        detail: `${Number(n.metrics.visitors ?? 0).toLocaleString('pt-BR')} ocorrências registradas${n.metrics.revenue > 0 ? ` · ${fmt(n.metrics.revenue)}` : ''}.`,
      });
    }
  }
  if (unattributedEvents > 0) {
    alerts.push({
      id: 'alert-unattrib',
      severity: 'info',
      title: 'Eventos sem origem atribuída',
      detail: `${pluralizePt(unattributedEvents, 'evento aguarda', 'eventos aguardam')} conciliação de atribuição.`,
    });
  }
  if (recoveryEdges.length === 0 && funnel.nodes.some((n) => RECOVERY_NODE_TYPES.has(n.type))) {
    alerts.push({
      id: 'alert-recovery-link',
      severity: 'info',
      title: 'Etapa de recuperação desconectada',
      detail: 'Conecte o retorno da recuperação para medir o valor salvo no painel.',
    });
  }

  // Block 7: Capacity demand estimate
  const dailyTraffic = Math.round(kpis.totalTraffic / 30);
  const dailyLeads = Math.max(0, Math.round(kpis.totalLeads / 30));
  const suggestedHandlers = Math.max(0, Math.ceil((kpis.hotLeadsCount + dailyLeads) / 35));

  // Block 8: Experiments, Decisions & Learnings, Open Tasks (zero PII)
  const experiments: ReportExperimentItem[] = (funnel.variations ?? []).map((v) => {
    if (v.abStats && (v.abStats.visitorsA > 0 || v.abStats.visitorsB > 0)) {
      const ev = computeAbTestSignificance(v.abStats);
      return {
        id: v.id,
        name: v.name,
        hypothesis: v.hypothesis,
        isActive: v.isActive,
        hasStats: true,
        confidencePct: ev.confidencePct,
        sampleProgressPct: ev.sampleProgressPct,
        rateA: ev.rateA,
        rateB: ev.rateB,
        relativeLiftPct: ev.relativeLiftPct,
        winner: ev.winner,
        canStop: ev.canStop,
        stoppingRuleMessage: ev.stoppingRuleMessage,
        projectedRevenueDelta: v.projectedRevenueDelta,
      };
    }
    return {
      id: v.id,
      name: v.name,
      hypothesis: v.hypothesis,
      isActive: v.isActive,
      hasStats: false,
      confidencePct: 0,
      sampleProgressPct: 0,
      rateA: 0,
      rateB: 0,
      relativeLiftPct: v.expectedLiftPct,
      winner: 'inconclusive',
      canStop: false,
      stoppingRuleMessage: 'Aguardando amostra estatística para avaliação.',
      projectedRevenueDelta: v.projectedRevenueDelta,
    };
  });

  const funnelBrainItems = brainItems.filter(
    (i) => i.funnelId === funnel.id && i.status !== 'arquivado',
  );
  const decisionsAndLearnings = funnelBrainItems
    .filter((i) => i.kind === 'decision' || i.kind === 'learning' || i.kind === 'idea')
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 5)
    .map(toBrainNote);

  const openTasks = brainTasks
    .filter((t) => t.funnelId === funnel.id && t.status !== 'done')
    .slice(0, 5)
    .map(toTaskSummary);

  // Per-node read-only dossier map
  const productById = new Map(products.map((p) => [p.id, p]));
  const nodeDetails: Record<string, ReportNodeDetail> = {};
  for (const node of funnel.nodes) {
    const prod = node.productId ? productById.get(node.productId) : undefined;
    nodeDetails[node.id] = {
      id: node.id,
      label: node.label,
      category: node.category,
      categoryLabel: NODE_CATEGORY_LABELS[node.category] ?? node.category,
      type: node.type,
      visitors: Number(node.metrics.visitors ?? 0),
      conversions: Number(node.metrics.conversions ?? 0),
      conversionRate: Number(node.metrics.conversionRate ?? 0),
      revenue: Number(node.metrics.revenue ?? 0),
      cost: Number(node.metrics.cost ?? 0),
      productName: prod?.name,
      productRoleLabel: prod ? VALUE_LADDER_ROLE_LABELS[prod.role] : undefined,
      productTicket: prod?.avgTicket,
      pageUrl: node.dossier?.pageUrl,
      creatives: (node.dossier?.creatives ?? []).map((c) => ({
        id: c.id,
        name: c.name,
        hook: c.hook,
      })),
      scripts: (node.dossier?.scripts ?? []).map((s) => ({
        id: s.id,
        title: s.title,
        content: s.content,
      })),
      testsCount: node.dossier?.testHistory?.length ?? 0,
      confidence: node.confidence,
      confidenceLabel: node.confidence ? NODE_CONFIDENCE_LABELS[node.confidence] : undefined,
      confidenceNote: node.confidenceNote,
      brainNotes: funnelBrainItems.filter((i) => i.nodeId === node.id).map(toBrainNote),
      tasks: brainTasks
        .filter((t) => t.funnelId === funnel.id && t.nodeId === node.id)
        .map(toTaskSummary),
    };
  }

  const confidenceCounts = computeNodeConfidenceCounts(funnel.nodes);
  const hasRealData =
    kpis.totalTraffic > 0 || kpis.totalRevenue > 0 || kpis.totalCost > 0;

  return {
    generatedAt: new Date().toISOString(),
    funnelId: funnel.id,
    funnelName: funnel.name,
    funnelDescription: funnel.description,
    brandName: brand?.name,
    categoryLabel: CATEGORY_LABELS[funnel.category] ?? funnel.category,
    objectiveType: objective.type,
    objectiveLabel: objective.label,
    currency,
    context: {
      versionLabel,
      modeLabel: funnel.mode === 'live' ? 'Dados Reais' : 'Simulação',
      statusLabel,
      updatedAtLabel: formatDatePt(funnel.updatedAt),
      attributionCoveragePct,
      totalEvents,
      dedupedEvents,
      lateEvents,
      unattributedEvents,
      hasPiiExposed: false,
    },
    verdict: {
      health,
      healthLabel,
      healthReason,
      narrativeLines,
    },
    kpis,
    scorecard,
    waterfall,
    layers,
    channels,
    levers,
    alerts: alerts.slice(0, 5),
    unitEconomics,
    capacity: {
      dailyTraffic,
      dailyLeads,
      hotLeadsCount: kpis.hotLeadsCount,
      overdueFollowUpsCount: kpis.overdueFollowUpsCount,
      expiringWindowsCount: kpis.expiringWindowsCount,
      suggestedHandlers,
    },
    experiments,
    decisionsAndLearnings,
    openTasks,
    nodeDetails,
    diagram: buildDiagramScene(funnel, products),
    hasRealData,
    confidenceCounts,
    executiveBrief: funnel.executiveBrief,
    ...(() => {
      const descendants =
        allFunnels.length > 0 ? collectDescendantSubfunnels(funnel, allFunnels) : [];
      return {
        includeSubfunnels: Boolean(includeSubfunnels && descendants.length > 0),
        subfunnelsCountAvailable: descendants.length,
        subfunnels:
          includeSubfunnels && descendants.length > 0
            ? descendants.map((d) => ({
                id: d.id,
                name: d.name,
                depth: d.depth,
                ownerEntityLabel: d.ownerEntityLabel || 'Camada Interna',
                nodesCount: d.nodesCount,
                edgesCount: d.edgesCount,
                visitors: d.rollup.visitors,
                conversions: d.rollup.conversions,
                conversionRate: d.rollup.conversionRate,
                cost: d.rollup.cost,
                revenue: d.rollup.revenue,
                roas: d.rollup.roas,
              }))
            : [],
      };
    })(),
  };
}
