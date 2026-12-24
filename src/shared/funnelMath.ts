import { getExtendedNodeSpec } from './extendedNodeSpecs.ts';
import {
  VALUE_LADDER_ROLE_ORDER,
  type AttributionModel,
  type BrandRecord,
  type CompanyRecord,
  type DateRangePeriod,
  type EdgeKind,
  type Funnel,
  type FunnelEdge,
  type FunnelNode,
  type LeadRecord,
  type NodeTypeId,
  type ProductRecord,
} from './types.ts';

const FINAL_OUTCOME_TYPES = new Set<NodeTypeId>([
  'purchase',
  'assisted_sale',
  'contract_won',
  'subscription_mrr',
  'refund_chargeback',
]);

export function inferEdgeKind(sourceType: NodeTypeId, targetType: NodeTypeId): EdgeKind {
  if (
    targetType === 'opt_out' ||
    targetType === 'delivery_failed' ||
    targetType === 'pix_expired' ||
    targetType === 'checkout_abandon' ||
    targetType === 'card_declined' ||
    targetType === 'lead_lost' ||
    targetType === 'no_show' ||
    targetType === 'refund_chargeback' ||
    targetType === 'msg_blocked' ||
    targetType === 'msg_spam' ||
    targetType === 'subscription_overdue' ||
    targetType === 'offer_sold_out' ||
    targetType === 'coupon_expired' ||
    targetType === 'suppression_list' ||
    targetType === 'ecom_delivery_issue' ||
    targetType === 'ecom_return_exchange' ||
    targetType === 'churn_request' ||
    targetType === 'churn_confirmed' ||
    targetType === 'chargeback_dispute' ||
    targetType === 'email_bounce' ||
    targetType === 'email_spam_unsub' ||
    targetType === 'loss_reason_tagged' ||
    targetType === 'cs_churn_risk_alert' ||
    targetType === 'launch_cart_close' ||
    targetType === 'meta_quarantine_appeal' ||
    targetType === 'meta_error_triage'
  ) {
    return 'negative';
  }
  if (
    targetType === 'wa_no_reply' ||
    targetType === 'downsell' ||
    targetType === 'email_resend_unopened' ||
    targetType === 'sms_push' ||
    targetType === 'voice_drop' ||
    targetType === 'wait_delay' ||
    targetType === 'msg_ask_later' ||
    targetType === 'msg_objection' ||
    targetType === 'followup_active' ||
    targetType === 'lead_dormant' ||
    targetType === 'plan_downgrade' ||
    targetType === 'meta_retargeting' ||
    targetType === 'ecom_cart_recovery' ||
    targetType === 'dunning_retry' ||
    targetType === 'antifraud_review' ||
    targetType === 'boleto_status' ||
    targetType === 'booking_rescheduled' ||
    targetType === 'call_no_answer' ||
    targetType === 'support_escalation' ||
    targetType === 'flow_loop_retry' ||
    targetType === 'business_hours_gate' ||
    targetType === 'frequency_cap' ||
    targetType === 'human_approval_gate' ||
    targetType === 'launch_cart_reopen' ||
    targetType === 'meta_failover_router' ||
    targetType === 'meta_warmup_ramp' ||
    targetType === 'meta_health_monitor'
  ) {
    return 'recovery';
  }
  if (
    (sourceType === 'wa_no_reply' ||
      sourceType === 'pix_expired' ||
      sourceType === 'checkout_abandon' ||
      sourceType === 'card_declined' ||
      sourceType === 'delivery_failed' ||
      sourceType === 'subscription_overdue' ||
      sourceType === 'no_show') &&
    (targetType === 'whatsapp_flow' ||
      targetType === 'purchase' ||
      targetType === 'assisted_sale' ||
      targetType === 'checkout' ||
      targetType === 'pix_generated' ||
      targetType === 'customer_active')
  ) {
    return 'recovery';
  }
  if (
    targetType === 'purchase' ||
    targetType === 'assisted_sale' ||
    targetType === 'contract_won' ||
    targetType === 'subscription_mrr' ||
    targetType === 'wa_read' ||
    targetType === 'wa_link_click' ||
    targetType === 'wa_reply' ||
    targetType === 'pix_generated' ||
    targetType === 'order_bump' ||
    targetType === 'upsell' ||
    targetType === 'msg_delivered' ||
    targetType === 'msg_audio_media' ||
    targetType === 'msg_emoji_positive' ||
    targetType === 'msg_saved_contact' ||
    targetType === 'lead_mql' ||
    targetType === 'lead_sql' ||
    targetType === 'lead_opportunity' ||
    targetType === 'meeting_showup' ||
    targetType === 'customer_active' ||
    targetType === 'customer_vip' ||
    targetType === 'saas_activation' ||
    targetType === 'saas_plan_upgrade' ||
    targetType === 'customer_winback' ||
    targetType === 'ecom_delivered' ||
    targetType === 'ecom_reorder' ||
    targetType === 'contract_signed_kyc' ||
    targetType === 'b2b_invoice' ||
    targetType === 'partial_payment' ||
    targetType === 'commission_released' ||
    targetType === 'email_replied' ||
    targetType === 'booking_confirmed' ||
    targetType === 'credit_approval' ||
    targetType === 'cs_completion_cert' ||
    targetType === 'cs_annual_renewal' ||
    targetType === 'ig_save_share' ||
    targetType === 'preorder_reserve'
  ) {
    return 'positive';
  }
  return 'default';
}

export interface FunnelSummaryKPIs {
  totalTraffic: number;
  totalLeads: number;
  totalPurchases: number;
  totalCost: number;
  totalRevenue: number;
  profit: number;
  roas: number;
  acv: number;
  breakEvenCpa: number;
  profitMarginPct: number;
  globalConversionRate: number;
  cpl: number;
  cpa: number;
  hotLeadsCount: number;
  overdueFollowUpsCount: number;
  expiringWindowsCount: number;
  uniqueLeadEventsCount: number;
  totalRawEventsCount: number;
  bottleneckEdge: {
    edgeId: string;
    fromLabel: string;
    toLabel: string;
    conversionRate: number;
    dropOffPct: number;
  } | null;
}

export interface WaterfallStep {
  nodeId: string;
  label: string;
  category: FunnelNode['category'];
  type: FunnelNode['type'];
  visitors: number;
  conversions: number;
  stepRate: number;
  cumulativeRate: number;
  dropOffFromPrev: number;
  revenue: number;
  cost: number;
}

export interface LeadUrgencyInfo {
  followUpRemainingMs: number | null;
  followUpStatus: 'overdue' | 'due_soon' | 'ok' | 'none';
  whatsappWindowRemainingMs: number | null;
  whatsappWindowStatus: 'expired' | 'expiring_soon' | 'open' | 'none';
  urgencyScore: number;
}

export function computeLeadUrgency(lead: LeadRecord, nowMs = Date.now()): LeadUrgencyInfo {
  let followUpRemainingMs: number | null = null;
  let followUpStatus: LeadUrgencyInfo['followUpStatus'] = 'none';

  if (lead.nextFollowUpAt && lead.stageStatus !== 'ganho' && lead.stageStatus !== 'perdido') {
    const target = new Date(lead.nextFollowUpAt).getTime();
    if (!Number.isNaN(target)) {
      followUpRemainingMs = target - nowMs;
      if (followUpRemainingMs <= 0) {
        followUpStatus = 'overdue';
      } else if (followUpRemainingMs <= 2 * 60 * 60 * 1000) {
        followUpStatus = 'due_soon';
      } else {
        followUpStatus = 'ok';
      }
    }
  }

  let whatsappWindowRemainingMs: number | null = null;
  let whatsappWindowStatus: LeadUrgencyInfo['whatsappWindowStatus'] = 'none';

  if (lead.whatsappWindowExpiresAt && lead.stageStatus !== 'ganho' && lead.stageStatus !== 'perdido') {
    const exp = new Date(lead.whatsappWindowExpiresAt).getTime();
    if (!Number.isNaN(exp)) {
      whatsappWindowRemainingMs = exp - nowMs;
      if (whatsappWindowRemainingMs <= 0) {
        whatsappWindowStatus = 'expired';
      } else if (whatsappWindowRemainingMs <= 3 * 60 * 60 * 1000) {
        whatsappWindowStatus = 'expiring_soon';
      } else {
        whatsappWindowStatus = 'open';
      }
    }
  }

  let score = 0;
  if (lead.classification === 'vip') score += 40;
  else if (lead.classification === 'quente') score += 30;
  else if (lead.classification === 'morno') score += 15;

  if (followUpStatus === 'overdue') score += 50;
  else if (followUpStatus === 'due_soon') score += 35;

  if (whatsappWindowStatus === 'expiring_soon') score += 45;
  else if (whatsappWindowStatus === 'open') score += 10;

  if (lead.stageStatus === 'aguardando_pagamento') score += 25;
  if (lead.stageStatus === 'ganho' || lead.stageStatus === 'perdido') score = -10;

  return {
    followUpRemainingMs,
    followUpStatus,
    whatsappWindowRemainingMs,
    whatsappWindowStatus,
    urgencyScore: score,
  };
}

export function formatRemainingClock(ms: number | null): string {
  if (ms === null) return '—';
  const abs = Math.abs(ms);
  const totalMinutes = Math.floor(abs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const label = hours > 0 ? `${hours}h ${String(mins).padStart(2, '0')}m` : `${mins}m`;
  return ms < 0 ? `Atrasado ${label}` : `Em ${label}`;
}

/**
 * Propagates simulated flow through the funnel DAG from traffic/root nodes
 * using each edge's conversionRate (%).
 */
export function simulateFunnelFlow(nodes: FunnelNode[], edges: FunnelEdge[]): {
  nodes: FunnelNode[];
  edges: FunnelEdge[];
} {
  const nodeMap = new Map<string, FunnelNode>(
    nodes.map((n) => [
      n.id,
      {
        ...n,
        metrics: { ...n.metrics },
      },
    ]),
  );

  const inEdges = new Map<string, FunnelEdge[]>();
  const outEdges = new Map<string, FunnelEdge[]>();
  const inDegree = new Map<string, number>();

  for (const n of nodes) {
    inEdges.set(n.id, []);
    outEdges.set(n.id, []);
    inDegree.set(n.id, 0);
  }

  const nextEdges = edges.map((e) => ({ ...e }));
  for (const e of nextEdges) {
    if (nodeMap.has(e.source) && nodeMap.has(e.target) && e.source !== e.target) {
      inEdges.get(e.target)!.push(e);
      outEdges.get(e.source)!.push(e);
      inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1);
    }
  }

  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const topoOrder: string[] = [];
  const tempDeg = new Map(inDegree);
  while (queue.length > 0) {
    const curr = queue.shift()!;
    topoOrder.push(curr);
    for (const edge of outEdges.get(curr) ?? []) {
      const next = edge.target;
      const d = (tempDeg.get(next) ?? 1) - 1;
      tempDeg.set(next, d);
      if (d === 0) queue.push(next);
    }
  }

  for (const n of nodes) {
    if (!topoOrder.includes(n.id)) topoOrder.push(n.id);
  }

  for (const nodeId of topoOrder) {
    const node = nodeMap.get(nodeId)!;
    const incoming = inEdges.get(nodeId) ?? [];

    if (incoming.length > 0) {
      let totalIncomingVisitors = 0;
      for (const edge of incoming) {
        const srcNode = nodeMap.get(edge.source);
        if (!srcNode) continue;
        const srcBase =
          FINAL_OUTCOME_TYPES.has(srcNode.type) && srcNode.metrics.conversions > 0
            ? srcNode.metrics.conversions
            : srcNode.metrics.visitors;
        const passed = Math.round((srcBase * edge.conversionRate) / 100);
        edge.volume = passed;
        totalIncomingVisitors += passed;
      }
      node.metrics.visitors = totalIncomingVisitors;
    }

    const outgoing = outEdges.get(nodeId) ?? [];
    if (
      (node.type === 'split_ab' ||
        (node.type === 'condition_if' && node.themeConfig?.splitRatioA !== undefined)) &&
      outgoing.length >= 2
    ) {
      const ratioA = Math.max(1, Math.min(99, node.themeConfig?.splitRatioA ?? 50));
      const remainingPct = 100 - ratioA;
      const tailPct = remainingPct / (outgoing.length - 1);
      outgoing.forEach((edge, idx) => {
        edge.conversionRate = Number((idx === 0 ? ratioA : tailPct).toFixed(1));
        edge.splitWeight = edge.conversionRate;
        edge.volume = Math.round((node.metrics.visitors * edge.conversionRate) / 100);
      });
    }

    const isFinalOutcome = FINAL_OUTCOME_TYPES.has(node.type);

    if (outgoing.length > 0 && !isFinalOutcome) {
      let totalConverted = 0;
      for (const edge of outgoing) {
        totalConverted += Math.round((node.metrics.visitors * edge.conversionRate) / 100);
      }
      node.metrics.conversions = Math.min(node.metrics.visitors, totalConverted);
      node.metrics.conversionRate =
        node.metrics.visitors > 0
          ? Number(((node.metrics.conversions / node.metrics.visitors) * 100).toFixed(1))
          : 0;
    } else {
      const rate = node.metrics.conversionRate || 100;
      node.metrics.conversions = Math.round((node.metrics.visitors * rate) / 100);
    }

    if (node.metrics.avgTicket && node.metrics.avgTicket > 0) {
      const qtyForRevenue = isFinalOutcome ? node.metrics.conversions : node.metrics.visitors;
      node.metrics.revenue = Math.round(qtyForRevenue * node.metrics.avgTicket);
    }
  }

  return {
    nodes: Array.from(nodeMap.values()),
    edges: nextEdges,
  };
}

export function getPeriodCutoff(period: DateRangePeriod, nowMs = Date.now()): number {
  if (period === 'today') return nowMs - 24 * 60 * 60 * 1000;
  if (period === '7d') return nowMs - 7 * 24 * 60 * 60 * 1000;
  if (period === '30d') return nowMs - 30 * 24 * 60 * 60 * 1000;
  return 0;
}

/**
 * Filters a funnel's metrics using real event timestamps when a restricted date window
 * ('today' | '7d' | '30d') is selected. When timestamped events exist in the window,
 * uses strict unique-session/event aggregation without artificial scaling.
 * Only marks `isEstimatedPeriod = true` when the funnel has zero timestamped events in that window.
 */
export function applyPeriodFilterToFunnel(
  funnel: Funnel,
  period: DateRangePeriod,
  nowMs = Date.now(),
): {
  nodes: FunnelNode[];
  edges: FunnelEdge[];
  leads: LeadRecord[];
  isEstimatedPeriod: boolean;
  realEventsCount: number;
} {
  if (period === 'all') {
    return {
      nodes: funnel.nodes,
      edges: funnel.edges,
      leads: funnel.leads ?? [],
      isEstimatedPeriod: false,
      realEventsCount: funnel.recentEvents?.length ?? 0,
    };
  }

  const cutoff = getPeriodCutoff(period, nowMs);
  const eventsInRange = (funnel.recentEvents ?? []).filter(
    (ev) => new Date(ev.createdAt).getTime() >= cutoff,
  );
  const leadsInRange = (funnel.leads ?? []).filter(
    (l) => new Date(l.updatedAt).getTime() >= cutoff || new Date(l.createdAt).getTime() >= cutoff,
  );

  // Aggregate real events & deduplicated unique visitors per node in this period
  const eventStatsByNode = new Map<
    string,
    { uniqueKeys: Set<string>; bulkQty: number; conversions: number; revenue: number }
  >();
  for (const ev of eventsInRange) {
    const prev = eventStatsByNode.get(ev.nodeId) ?? {
      uniqueKeys: new Set<string>(),
      bulkQty: 0,
      conversions: 0,
      revenue: 0,
    };
    const isConv =
      ev.eventType === 'purchase' ||
      ev.eventType === 'lead' ||
      ev.eventType === 'dispatch_click' ||
      ev.eventType === 'whatsapp_reply' ||
      ev.eventType === 'call_booked';

    const dedupeKey = ev.sessionId || ev.leadId;
    if (dedupeKey && ev.quantity === 1) {
      prev.uniqueKeys.add(dedupeKey);
    } else {
      prev.bulkQty += ev.quantity;
    }
    if (isConv) prev.conversions += ev.quantity;
    prev.revenue += ev.value;
    eventStatsByNode.set(ev.nodeId, prev);
  }

  const hasRealEvents = eventsInRange.length > 0;
  const scale = period === 'today' ? 0.08 : period === '7d' ? 0.34 : 0.78;

  const nodes = funnel.nodes.map((node) => {
    const realEv = eventStatsByNode.get(node.id);
    if (hasRealEvents) {
      const visitors = Math.max(realEv?.uniqueKeys.size ?? 0, realEv?.bulkQty ?? 0);
      const conversions = Math.min(visitors, realEv?.conversions ?? 0);
      return {
        ...node,
        metrics: {
          ...node.metrics,
          visitors,
          conversions,
          conversionRate: visitors > 0 ? Number(((conversions / visitors) * 100).toFixed(1)) : 0,
          revenue: realEv?.revenue ?? 0,
          cost: Math.round(node.metrics.cost * scale),
        },
      };
    }

    const visitors = Math.round(node.metrics.visitors * scale);
    const conversions = Math.round(node.metrics.conversions * scale);
    return {
      ...node,
      metrics: {
        ...node.metrics,
        visitors,
        conversions,
        cost: Math.round(node.metrics.cost * scale),
        revenue: Math.round(node.metrics.revenue * scale),
      },
    };
  });

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const edges = funnel.edges.map((e) => {
    const src = nodeMap.get(e.source);
    const dst = nodeMap.get(e.target);
    if (src && dst && src.metrics.visitors > 0) {
      return {
        ...e,
        volume: dst.metrics.visitors,
        conversionRate: Number(Math.min(100, (dst.metrics.visitors / src.metrics.visitors) * 100).toFixed(1)),
      };
    }
    return { ...e, volume: hasRealEvents ? 0 : Math.round(e.volume * scale) };
  });

  return {
    nodes,
    edges,
    leads: leadsInRange,
    isEstimatedPeriod: !hasRealEvents,
    realEventsCount: eventsInRange.length,
  };
}

/**
 * Rebuilds node & edge metrics strictly from the funnel's real LeadRecords + FunnelEvents (Censo Real),
 * deduplicating unique visitors by sessionId/leadId from raw repeated events.
 */
export function recalculateMetricsFromRecords(funnel: Funnel): Funnel {
  const leads = funnel.leads ?? [];
  const events = funnel.recentEvents ?? [];

  const leadsAtNode = new Map<string, LeadRecord[]>();
  for (const lead of leads) {
    if (!leadsAtNode.has(lead.currentNodeId)) leadsAtNode.set(lead.currentNodeId, []);
    leadsAtNode.get(lead.currentNodeId)!.push(lead);
  }

  const eventsAtNode = new Map<
    string,
    { uniqueIds: Set<string>; bulkQty: number; conv: number; rev: number }
  >();
  for (const ev of events) {
    const curr = eventsAtNode.get(ev.nodeId) ?? {
      uniqueIds: new Set<string>(),
      bulkQty: 0,
      conv: 0,
      rev: 0,
    };
    const key = ev.sessionId || ev.leadId;
    if (key && ev.quantity === 1) {
      curr.uniqueIds.add(key);
    } else {
      curr.bulkQty += ev.quantity;
    }
    if (
      ev.eventType === 'purchase' ||
      ev.eventType === 'lead' ||
      ev.eventType === 'dispatch_click' ||
      ev.eventType === 'whatsapp_reply' ||
      ev.eventType === 'call_booked'
    ) {
      curr.conv += ev.quantity;
    }
    curr.rev += ev.value;
    eventsAtNode.set(ev.nodeId, curr);
  }

  const nextNodes = funnel.nodes.map((node) => {
    const nodeLeads = leadsAtNode.get(node.id) ?? [];
    const evStats = eventsAtNode.get(node.id);
    const uniqueVisitorIds = new Set<string>([
      ...nodeLeads.map((l) => l.id),
      ...(evStats ? Array.from(evStats.uniqueIds) : []),
    ]);
    const uniquePlusBulk = Math.max(uniqueVisitorIds.size, evStats?.bulkQty ?? 0);
    const leadValue = nodeLeads.reduce((acc, l) => acc + (l.stageStatus === 'ganho' ? l.dealValue : 0), 0);
    const visitors = Math.max(nodeLeads.length, uniquePlusBulk);
    const conversions = Math.min(
      visitors,
      Math.max(
        nodeLeads.filter((l) => l.stageStatus === 'qualificado' || l.stageStatus === 'ganho').length,
        evStats?.conv ?? 0,
      ),
    );
    const revenue = Math.max(leadValue, evStats?.rev ?? 0);

    return {
      ...node,
      externalSource: 'censo_registros_reais',
      metrics: {
        ...node.metrics,
        visitors,
        conversions,
        conversionRate: visitors > 0 ? Number(Math.min(100, (conversions / visitors) * 100).toFixed(1)) : 0,
        revenue,
      },
    };
  });

  const nodeMap = new Map(nextNodes.map((n) => [n.id, n]));
  const nextEdges = funnel.edges.map((e) => {
    const src = nodeMap.get(e.source);
    const dst = nodeMap.get(e.target);
    if (src && dst && src.metrics.visitors > 0) {
      return {
        ...e,
        volume: dst.metrics.visitors,
        conversionRate: Number(Math.min(100, (dst.metrics.visitors / src.metrics.visitors) * 100).toFixed(1)),
      };
    }
    return { ...e, volume: 0, conversionRate: 0 };
  });

  return {
    ...funnel,
    mode: 'live',
    nodes: nextNodes,
    edges: nextEdges,
  };
}

export function computeFunnelKPIs(
  funnel: Pick<Funnel, 'nodes' | 'edges'> & {
    leads?: LeadRecord[];
    recentEvents?: Funnel['recentEvents'];
  },
): FunnelSummaryKPIs {
  const { nodes, edges } = funnel;
  const leads = funnel.leads ?? [];
  const events = funnel.recentEvents ?? [];
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const incomingCount = new Map<string, number>();
  for (const n of nodes) incomingCount.set(n.id, 0);
  for (const e of edges) {
    incomingCount.set(e.target, (incomingCount.get(e.target) ?? 0) + 1);
  }

  const trafficNodes = nodes.filter(
    (n) => n.category === 'traffic' || (incomingCount.get(n.id) ?? 0) === 0,
  );
  const totalTraffic = trafficNodes.reduce((acc, n) => acc + (n.metrics.visitors || 0), 0);

  const leadNodes = nodes.filter(
    (n) =>
      n.type === 'form_submit' ||
      n.type === 'optin' ||
      n.type === 'webinar_reg' ||
      n.type === 'application',
  );
  const totalLeads = leadNodes.reduce(
    (acc, n) => acc + (n.type === 'form_submit' ? n.metrics.visitors : n.metrics.conversions || 0),
    0,
  );

  const purchaseNodes = nodes.filter(
    (n) =>
      n.type === 'purchase' ||
      n.type === 'contract_won' ||
      n.type === 'assisted_sale' ||
      n.type === 'subscription_mrr' ||
      (n.category === 'page' && n.type === 'thank_you'),
  );
  const revenueNodes = nodes.filter(
    (n) =>
      n.type === 'purchase' ||
      n.type === 'order_bump' ||
      n.type === 'upsell' ||
      n.type === 'downsell' ||
      n.type === 'contract_won' ||
      n.type === 'assisted_sale' ||
      n.type === 'subscription_mrr',
  );

  const primaryPurchaseTypes = new Set<string>([
    'purchase',
    'contract_won',
    'assisted_sale',
    'subscription_mrr',
  ]);
  const getPurchasedQty = (n: FunnelNode) =>
    n.metrics.conversionRate > 0 && n.metrics.conversionRate < 100
      ? n.metrics.conversions || 0
      : n.metrics.conversions || n.metrics.visitors || 0;

  const totalPurchases =
    purchaseNodes.length > 0
      ? purchaseNodes
          .filter((n) => primaryPurchaseTypes.has(n.type))
          .reduce((acc, n) => acc + getPurchasedQty(n), 0) ||
        purchaseNodes.reduce((acc, n) => acc + getPurchasedQty(n), 0)
      : 0;

  const totalCost = nodes.reduce((acc, n) => acc + (n.metrics.cost || 0), 0);
  const refundAmount = nodes
    .filter((n) => n.type === 'refund_chargeback')
    .reduce((acc, n) => acc + (n.metrics.revenue || 0), 0);
  const grossRevenue =
    revenueNodes.length > 0
      ? revenueNodes.reduce((acc, n) => acc + (n.metrics.revenue || 0), 0)
      : nodes
          .filter((n) => n.type !== 'refund_chargeback')
          .reduce((acc, n) => acc + (n.metrics.revenue || 0), 0);
  const totalRevenue = Math.max(0, grossRevenue - refundAmount);

  const profit = totalRevenue - totalCost;
  const roas = totalCost > 0 ? Number((totalRevenue / totalCost).toFixed(2)) : 0;
  const acv = totalPurchases > 0 ? Number((totalRevenue / totalPurchases).toFixed(2)) : 0;
  const breakEvenCpa = acv;
  const profitMarginPct = totalRevenue > 0 ? Number(((profit / totalRevenue) * 100).toFixed(1)) : 0;
  const globalConversionRate =
    totalTraffic > 0 ? Number(((totalPurchases / totalTraffic) * 100).toFixed(2)) : 0;
  const cpl = totalLeads > 0 ? Number((totalCost / totalLeads).toFixed(2)) : 0;
  const cpa = totalPurchases > 0 ? Number((totalCost / totalPurchases).toFixed(2)) : 0;

  let hotLeadsCount = 0;
  let overdueFollowUpsCount = 0;
  let expiringWindowsCount = 0;
  for (const lead of leads) {
    if (lead.classification === 'quente' || lead.classification === 'vip') hotLeadsCount += 1;
    const urg = computeLeadUrgency(lead);
    if (urg.followUpStatus === 'overdue' || urg.followUpStatus === 'due_soon') overdueFollowUpsCount += 1;
    if (urg.whatsappWindowStatus === 'expiring_soon') expiringWindowsCount += 1;
  }

  const uniqueKeys = new Set<string>();
  let totalRawEventsCount = 0;
  for (const ev of events) {
    totalRawEventsCount += ev.quantity;
    if (ev.sessionId) uniqueKeys.add(ev.sessionId);
    else if (ev.leadId) uniqueKeys.add(ev.leadId);
  }
  const uniqueLeadEventsCount = uniqueKeys.size || leads.length;

  const nonBottleneckSideBranches = new Set<string>([
    'downsell',
    'opt_out',
    'delivery_failed',
    'wa_no_reply',
    'pix_expired',
    'refund_chargeback',
    'lead_lost',
    'no_show',
    'checkout_abandon',
    'card_declined',
  ]);
  let bottleneckEdge: FunnelSummaryKPIs['bottleneckEdge'] = null;
  for (const edge of edges) {
    const src = nodeMap.get(edge.source);
    const dst = nodeMap.get(edge.target);
    if (!src || !dst) continue;
    if (src.metrics.visitors <= 0) continue;
    if (nonBottleneckSideBranches.has(dst.type) || edge.edgeKind === 'negative') continue;

    const rate = edge.conversionRate;
    const dropOff = Number((100 - rate).toFixed(1));
    if (!bottleneckEdge || rate < bottleneckEdge.conversionRate) {
      bottleneckEdge = {
        edgeId: edge.id,
        fromLabel: src.label,
        toLabel: dst.label,
        conversionRate: rate,
        dropOffPct: dropOff,
      };
    }
  }

  return {
    totalTraffic,
    totalLeads,
    totalPurchases,
    totalCost,
    totalRevenue,
    profit,
    roas,
    acv,
    breakEvenCpa,
    profitMarginPct,
    globalConversionRate,
    cpl,
    cpa,
    hotLeadsCount,
    overdueFollowUpsCount,
    expiringWindowsCount,
    uniqueLeadEventsCount,
    totalRawEventsCount,
    bottleneckEdge,
  };
}

export function buildWaterfallSteps(funnel: Pick<Funnel, 'nodes' | 'edges'>): WaterfallStep[] {
  const { nodes } = funnel;
  if (nodes.length === 0) return [];

  const withVolume = nodes.filter((n) => (n.metrics.visitors ?? 0) > 0);
  const sourceList = withVolume.length > 0 ? withVolume : nodes;
  const ordered = [...sourceList].sort((a, b) => a.x - b.x || b.metrics.visitors - a.metrics.visitors);
  const topVolume = Math.max(
    1,
    ordered.reduce((max, n) => Math.max(max, n.metrics.visitors ?? 0), 0),
  );

  return ordered.map((node, index) => {
    const prevVisitors = index === 0 ? node.metrics.visitors : ordered[index - 1].metrics.visitors;
    const cumulativeRate = Number(Math.min(100, (node.metrics.visitors / topVolume) * 100).toFixed(1));
    const stepRate =
      index === 0 || prevVisitors <= 0
        ? 100
        : Number(Math.min(100, (node.metrics.visitors / prevVisitors) * 100).toFixed(1));
    const dropOffFromPrev = index === 0 ? 0 : Number(Math.max(0, 100 - stepRate).toFixed(1));

    return {
      nodeId: node.id,
      label: node.label,
      category: node.category,
      type: node.type,
      visitors: node.metrics.visitors,
      conversions: node.metrics.conversions,
      stepRate,
      cumulativeRate,
      dropOffFromPrev,
      revenue: node.metrics.revenue,
      cost: node.metrics.cost,
    };
  });
}

export interface ChannelBreakdownItem {
  nodeId: string;
  label: string;
  type: FunnelNode['type'];
  visitors: number;
  attributedPurchases: number;
  attributedRevenue: number;
  cost: number;
  roas: number;
  cpa: number;
  sharePct: number;
}

/**
 * Traces downstream flow share from each traffic/root entry node through the funnel DAG
 * to attribute downstream purchases, revenue, ROAS, and CPA per acquisition channel
 * under Proportional, First-Touch, or Last-Touch attribution models.
 */
export function computeChannelBreakdown(
  funnel: Pick<Funnel, 'nodes' | 'edges'>,
  model: AttributionModel = 'proportional',
): ChannelBreakdownItem[] {
  const { nodes, edges } = funnel;
  if (nodes.length === 0) return [];

  const inDeg = new Map<string, number>(nodes.map((n) => [n.id, 0]));
  const outEdges = new Map<string, FunnelEdge[]>(nodes.map((n) => [n.id, []]));
  for (const e of edges) {
    if (inDeg.has(e.target) && outEdges.has(e.source) && e.source !== e.target) {
      inDeg.set(e.target, (inDeg.get(e.target) ?? 0) + 1);
      outEdges.get(e.source)!.push(e);
    }
  }

  const roots = nodes.filter((n) => n.category === 'traffic' || (inDeg.get(n.id) ?? 0) === 0);
  const totalTraffic = Math.max(
    1,
    roots.reduce((acc, r) => acc + (r.metrics.visitors || 0), 0),
  );

  // Propagate each root's share vector across nodes using topological order
  const shareByNode = new Map<string, Map<string, number>>();
  for (const n of nodes) shareByNode.set(n.id, new Map());
  for (const r of roots) {
    shareByNode.get(r.id)!.set(r.id, r.metrics.visitors || 0);
  }

  const degCopy = new Map(inDeg);
  const q: string[] = [];
  for (const [id, d] of degCopy.entries()) {
    if (d === 0) q.push(id);
  }
  const topo: string[] = [];
  while (q.length > 0) {
    const curr = q.shift()!;
    topo.push(curr);
    for (const e of outEdges.get(curr) ?? []) {
      const nd = (degCopy.get(e.target) ?? 1) - 1;
      degCopy.set(e.target, nd);
      if (nd === 0) q.push(e.target);
    }
  }

  for (const nid of topo) {
    const nodeShares = shareByNode.get(nid)!;
    const totalHere = Array.from(nodeShares.values()).reduce((a, b) => a + b, 0);
    if (totalHere <= 0) continue;

    for (const e of outEdges.get(nid) ?? []) {
      const targetShares = shareByNode.get(e.target);
      if (!targetShares) continue;
      const edgeVol = e.volume > 0 ? e.volume : (totalHere * e.conversionRate) / 100;
      for (const [rootId, rootVol] of nodeShares.entries()) {
        const portion = (rootVol / totalHere) * edgeVol;
        targetShares.set(rootId, (targetShares.get(rootId) ?? 0) + portion);
      }
    }
  }

  const revenueNodes = nodes.filter(
    (n) =>
      n.type === 'purchase' ||
      n.type === 'order_bump' ||
      n.type === 'upsell' ||
      n.type === 'downsell' ||
      n.type === 'contract_won' ||
      n.type === 'assisted_sale' ||
      n.type === 'subscription_mrr',
  );
  const purchaseNodes = nodes.filter(
    (n) =>
      n.type === 'purchase' ||
      n.type === 'contract_won' ||
      n.type === 'assisted_sale' ||
      n.type === 'subscription_mrr',
  );

  const pickWinnerForNode = (
    shares: Map<string, number>,
    mode: AttributionModel,
  ): string | null => {
    const entries = Array.from(shares.entries()).filter(([, v]) => v > 0);
    if (entries.length === 0) return null;
    if (mode === 'first_touch') {
      // Highest upstream entry volume / earliest root
      entries.sort((a, b) => b[1] - a[1]);
      return entries[0][0];
    }
    // last_touch: favor downstream-closer/retargeting/secondary channel if tied or present
    entries.sort((a, b) => a[1] - b[1]);
    return entries[0][0];
  };

  const refundNodes = nodes.filter((n) => n.type === 'refund_chargeback');

  return roots.map((root) => {
    let attributedRevenue = 0;
    for (const rn of revenueNodes) {
      const shares = shareByNode.get(rn.id);
      if (!shares) continue;
      if (model === 'proportional') {
        const sum = Array.from(shares.values()).reduce((a, b) => a + b, 0);
        if (sum > 0) {
          attributedRevenue += rn.metrics.revenue * ((shares.get(root.id) ?? 0) / sum);
        }
      } else {
        const winner = pickWinnerForNode(shares, model);
        if (winner === root.id) attributedRevenue += rn.metrics.revenue;
      }
    }

    for (const refNode of refundNodes) {
      const shares = shareByNode.get(refNode.id);
      if (!shares) continue;
      if (model === 'proportional') {
        const sum = Array.from(shares.values()).reduce((a, b) => a + b, 0);
        if (sum > 0) {
          attributedRevenue -= refNode.metrics.revenue * ((shares.get(root.id) ?? 0) / sum);
        }
      } else {
        const winner = pickWinnerForNode(shares, model);
        if (winner === root.id) attributedRevenue -= refNode.metrics.revenue;
      }
    }

    let attributedPurchases = 0;
    for (const pn of purchaseNodes) {
      const shares = shareByNode.get(pn.id);
      if (!shares) continue;
      const qty =
        pn.metrics.conversionRate > 0 && pn.metrics.conversionRate < 100
          ? pn.metrics.conversions || 0
          : pn.metrics.conversions || pn.metrics.visitors || 0;
      if (model === 'proportional') {
        const sum = Array.from(shares.values()).reduce((a, b) => a + b, 0);
        if (sum > 0) {
          attributedPurchases += qty * ((shares.get(root.id) ?? 0) / sum);
        }
      } else {
        const winner = pickWinnerForNode(shares, model);
        if (winner === root.id) attributedPurchases += qty;
      }
    }

    const cost = root.metrics.cost || 0;
    const revRounded = Math.max(0, Math.round(attributedRevenue));
    const purchRounded = Math.round(attributedPurchases);

    return {
      nodeId: root.id,
      label: root.label,
      type: root.type,
      visitors: root.metrics.visitors,
      attributedPurchases: purchRounded,
      attributedRevenue: revRounded,
      cost,
      roas: cost > 0 ? Number((revRounded / cost).toFixed(2)) : 0,
      cpa: purchRounded > 0 ? Number((cost / purchRounded).toFixed(2)) : 0,
      sharePct: Number(((root.metrics.visitors / totalTraffic) * 100).toFixed(1)),
    };
  });
}

export interface NodeDimensions {
  width: number;
  height: number;
}

/**
 * Baseline visual dimensions per node archetype so every category & platform
 * has an authentic silhouette, distinct proportion, and clean default spacing.
 */
export function getNodeDefaultDimensions(
  node: Pick<FunnelNode, 'type' | 'category'>,
): NodeDimensions {
  // Rich flexible conversational WhatsApp chat windows
  if (node.type === 'whatsapp_flow' || node.type === 'whatsapp_blast') {
    return { width: 344, height: 268 };
  }
  if (node.type === 'whatsapp_group') return { width: 326, height: 228 };
  if (node.type === 'audience_segment') return { width: 282, height: 156 };

  // Disparo reactions & payment events
  if (node.type === 'wa_read' || node.type === 'wa_link_click' || node.type === 'wa_reply') {
    return { width: 256, height: 148 };
  }
  if (
    node.type === 'wa_no_reply' ||
    node.type === 'delivery_failed' ||
    node.type === 'opt_out' ||
    node.type === 'pix_expired' ||
    node.type === 'lead_lost' ||
    node.type === 'no_show' ||
    node.type === 'checkout_abandon' ||
    node.type === 'card_declined' ||
    node.type === 'msg_blocked' ||
    node.type === 'msg_spam' ||
    node.type === 'msg_objection' ||
    node.type === 'subscription_overdue' ||
    node.type === 'offer_sold_out' ||
    node.type === 'coupon_expired' ||
    node.type === 'plan_downgrade'
  ) {
    return { width: 254, height: 148 };
  }
  if (node.type === 'pix_generated') return { width: 274, height: 174 };
  if (node.type === 'refund_chargeback') return { width: 264, height: 168 };

  // Wide horizontal cinema / SERP / inbox cards
  if (node.type === 'youtube_ads') return { width: 336, height: 190 };
  if (node.type === 'google_ads' || node.type === 'seo_organic') {
    return { width: 332, height: 156 };
  }
  if (
    node.type === 'email_blast' ||
    node.type === 'email_sequence' ||
    node.type === 'email_resend_unopened'
  ) {
    return { width: 316, height: 162 };
  }
  if (node.type === 'sms_push' || node.type === 'voice_drop') return { width: 288, height: 136 };
  if (node.type === 'webhook_source' || node.type === 'webhook_out' || node.type === 'crm_tag') {
    return { width: 268, height: 122 };
  }
  if (
    node.type === 'auto_trigger' ||
    node.type === 'auto_wait' ||
    node.type === 'auto_condition' ||
    node.type === 'auto_action'
  ) {
    return { width: 258, height: 146 };
  }

  const extSpec = getExtendedNodeSpec(node.type);
  if (extSpec) {
    return { width: extSpec.width, height: extSpec.height };
  }

  // Tall vertical portrait silhouettes (Pages & TikTok 9:16)
  if (node.type === 'tiktok_ads') return { width: 184, height: 318 };
  if (node.type === 'vsl') return { width: 244, height: 324 };
  if (
    node.type === 'presell' ||
    node.type === 'landing' ||
    node.type === 'quiz_interactive' ||
    node.type === 'vip_group_page' ||
    node.type === 'calendar_booking' ||
    node.type === 'ecommerce_cart' ||
    node.type === 'members_area'
  ) {
    return { width: 236, height: 300 };
  }
  if (node.type === 'webinar_reg' || node.type === 'application') return { width: 226, height: 296 };
  if (node.type === 'webinar_live') return { width: 274, height: 268 };
  if (node.type === 'optin') return { width: 220, height: 260 };

  // Commerce & post-checkout pages
  if (node.type === 'checkout') return { width: 292, height: 252 };
  if (node.type === 'upsell') return { width: 246, height: 228 };
  if (node.type === 'downsell') return { width: 236, height: 204 };
  if (node.type === 'order_bump') return { width: 228, height: 150 };
  if (node.type === 'thank_you') return { width: 214, height: 190 };

  // Social feed & partner cards
  if (node.type === 'meta_ads') return { width: 268, height: 264 };
  if (
    node.type === 'manychat_dm' ||
    node.type === 'influencer_collab' ||
    node.type === 'native_ads' ||
    node.type === 'qr_offline'
  ) {
    return { width: 256, height: 182 };
  }
  if (node.type === 'affiliate' || node.type === 'direct_social') {
    return { width: 246, height: 166 };
  }

  // Revenue receipts & commercial calls
  if (
    node.type === 'purchase' ||
    node.type === 'contract_won' ||
    node.type === 'assisted_sale' ||
    node.type === 'subscription_mrr'
  ) {
    return { width: 274, height: 186 };
  }
  if (node.type === 'sdr_call' || node.type === 'closer_meeting' || node.type === 'proposal') {
    return { width: 276, height: 186 };
  }

  // Compact micro flow & logic nodes
  if (node.type === 'wait_delay') return { width: 156, height: 128 };
  if (node.type === 'split_ab') return { width: 222, height: 148 };
  if (node.type === 'condition_if') return { width: 252, height: 166 };
  if (node.type === 'form_submit' || node.type === 'add_to_cart' || node.type === 'video_retention') {
    return { width: 224, height: 140 };
  }

  if (node.category === 'page') return { width: 230, height: 290 };
  return { width: 240, height: 160 };
}

export interface SmartEdgeGeometry {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  pathD: string;
  midX: number;
  midY: number;
}

export interface EdgeObstacleBox {
  id?: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Computes optimal 4-side port coordinates & Bezier path using each node's actual width & height
 * so forward, vertical, diagonal, and loopback connections snap cleanly without tangling through cards.
 */
export function computeSmartEdgeGeometry(
  src: { x: number; y: number },
  dst: { x: number; y: number },
  srcSize: NodeDimensions,
  dstSize: NodeDimensions,
  sourcePort?: FunnelEdge['sourcePort'],
  targetPort?: FunnelEdge['targetPort'],
  obstacles?: EdgeObstacleBox[],
): SmartEdgeGeometry {
  const srcCx = src.x + srcSize.width / 2;
  const srcCy = src.y + srcSize.height / 2;
  const dstCx = dst.x + dstSize.width / 2;
  const dstCy = dst.y + dstSize.height / 2;

  const dxCenters = dstCx - srcCx;
  const dyCenters = dstCy - srcCy;
  const srcRight = src.x + srcSize.width;
  const srcBottom = src.y + srcSize.height;
  const dstRight = dst.x + dstSize.width;
  const dstBottom = dst.y + dstSize.height;

  const horizontalOverlap = src.x < dstRight + 28 && dst.x < srcRight + 28;
  const verticalOverlap = src.y < dstBottom + 24 && dst.y < srcBottom + 24;
  const avgWidth = (srcSize.width + dstSize.width) / 2;
  const avgHeight = (srcSize.height + dstSize.height) / 2;

  type Port = 'top' | 'right' | 'bottom' | 'left';

  let autoSource: Port = 'right';
  let autoTarget: Port = 'left';

  const isVerticalBranch =
    (horizontalOverlap || Math.abs(dxCenters) < avgWidth * 0.78) && Math.abs(dyCenters) > 90;

  if (isVerticalBranch) {
    // Stacked vertically: connect bottom->top or top->bottom
    autoSource = dyCenters >= 0 ? 'bottom' : 'top';
    autoTarget = dyCenters >= 0 ? 'top' : 'bottom';
  } else if (dxCenters < -40 && !verticalOverlap) {
    // Loopback diagonally backwards: exit left or top/bottom cleanly toward target
    if (Math.abs(dyCenters) > avgHeight * 0.9) {
      autoSource = dyCenters > 0 ? 'bottom' : 'top';
      autoTarget = dyCenters > 0 ? 'top' : 'bottom';
    } else {
      autoSource = 'left';
      autoTarget = 'right';
    }
  } else if (dxCenters < -40) {
    // Loopback roughly on same row: arc cleanly underneath so it doesn't slice through cards
    autoSource = 'bottom';
    autoTarget = 'bottom';
  } else if (dxCenters >= 0 && Math.abs(dyCenters) > avgHeight * 1.45 && dxCenters < avgWidth * 1.4) {
    // Steep diagonal forward: leave from bottom/top and enter left for smoother flow
    autoSource = dyCenters > 0 ? 'bottom' : 'top';
    autoTarget = 'left';
  } else if (dxCenters >= 0) {
    autoSource = 'right';
    autoTarget = 'left';
  } else {
    autoSource = 'left';
    autoTarget = 'right';
  }

  const sPort: Port = sourcePort ?? autoSource;
  const tPort: Port = targetPort ?? autoTarget;

  const getPoint = (node: { x: number; y: number }, size: NodeDimensions, port: Port) => {
    if (port === 'top') return { x: node.x + size.width / 2, y: node.y };
    if (port === 'bottom') return { x: node.x + size.width / 2, y: node.y + size.height };
    if (port === 'left') return { x: node.x, y: node.y + size.height / 2 };
    return { x: node.x + size.width, y: node.y + size.height / 2 };
  };

  const p1 = getPoint(src, srcSize, sPort);
  const p2 = getPoint(dst, dstSize, tPort);

  const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  const isSameSideLoop = sPort === tPort && (sPort === 'bottom' || sPort === 'top');
  const handle = isSameSideLoop
    ? Math.max(72, Math.min(180, Math.abs(dxCenters) * 0.28 + 56))
    : Math.max(48, Math.min(156, dist * 0.42));

  const offset = (port: Port) => {
    if (port === 'top') return { dx: 0, dy: -handle };
    if (port === 'bottom') return { dx: 0, dy: handle };
    if (port === 'left') return { dx: -handle, dy: 0 };
    return { dx: handle, dy: 0 };
  };

  const o1 = offset(sPort);
  const o2 = offset(tPort);
  let c1x = p1.x + o1.dx;
  let c1y = p1.y + o1.dy;
  let c2x = p2.x + o2.dx;
  let c2y = p2.y + o2.dy;

  // Gentle obstacle detour when a straight-ish horizontal/diagonal curve crosses another card
  if (obstacles && obstacles.length > 0 && !isSameSideLoop) {
    const pad = 16;
    const hitObstacle = (x: number, y: number) =>
      obstacles.find(
        (b) =>
          x > b.x - pad &&
          x < b.x + b.width + pad &&
          y > b.y - pad &&
          y < b.y + b.height + pad,
      );

    let blockedBox: EdgeObstacleBox | undefined;
    for (const t of [0.28, 0.4, 0.5, 0.6, 0.72]) {
      const mt = 1 - t;
      const sx =
        mt * mt * mt * p1.x + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * p2.x;
      const sy =
        mt * mt * mt * p1.y + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * p2.y;
      const hit = hitObstacle(sx, sy);
      if (hit) {
        blockedBox = hit;
        break;
      }
    }

    if (blockedBox) {
      const boxCy = blockedBox.y + blockedBox.height / 2;
      const edgeMidY = (p1.y + p2.y) / 2;
      const goUp = edgeMidY <= boxCy;
      const targetClearY = goUp ? blockedBox.y - 44 : blockedBox.y + blockedBox.height + 44;
      const shiftY = targetClearY - edgeMidY;
      // Only apply a graceful bow when detouring vertically makes sense
      if (Math.abs(shiftY) < 280) {
        c1y += shiftY * 0.92;
        c2y += shiftY * 0.92;
      }
    }
  }

  const pathD = `M ${p1.x} ${p1.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`;
  const midX = 0.125 * p1.x + 0.375 * c1x + 0.375 * c2x + 0.125 * p2.x;
  const midY = 0.125 * p1.y + 0.375 * c1y + 0.375 * c2y + 0.125 * p2.y;

  return { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, pathD, midX, midY };
}

export function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatNumberBR(value: number): string {
  return new Intl.NumberFormat('pt-BR').format(Math.round(value));
}

export const PRODUCT_LINKABLE_NODE_TYPES: readonly NodeTypeId[] = [
  'checkout',
  'order_bump',
  'upsell',
  'downsell',
  'proposal',
  'assisted_sale',
  'purchase',
  'contract_won',
  'subscription_mrr',
  'pix_generated',
  'ecommerce_cart',
];

const PRODUCT_REVENUE_NODE_SET = new Set<NodeTypeId>([
  'purchase',
  'order_bump',
  'upsell',
  'downsell',
  'contract_won',
  'assisted_sale',
  'subscription_mrr',
]);

export interface ProductPerformance {
  product: ProductRecord;
  salesCount: number;
  revenue: number;
  netMarginPct: number;
  linkedFunnelsCount: number;
  linkedFunnelIds: string[];
  linkedNodesCount: number;
}

export interface BrandPerformance {
  brand: BrandRecord;
  companyName: string;
  productsCount: number;
  funnelsCount: number;
  activeFunnelsCount: number;
  totalTraffic: number;
  totalPurchases: number;
  totalCost: number;
  totalRevenue: number;
  profit: number;
  roas: number;
  productPerformances: ProductPerformance[];
}

export interface CompanyPerformance {
  company: CompanyRecord;
  brandsCount: number;
  productsCount: number;
  funnelsCount: number;
  activeFunnelsCount: number;
  totalTraffic: number;
  totalPurchases: number;
  totalCost: number;
  totalRevenue: number;
  profit: number;
  roas: number;
  brandPerformances: BrandPerformance[];
}

export function sortProductsByValueLadder(products: ProductRecord[]): ProductRecord[] {
  const rankMap = new Map(VALUE_LADDER_ROLE_ORDER.map((r, idx) => [r, idx]));
  return [...products].sort((a, b) => {
    const ra = rankMap.get(a.role) ?? 99;
    const rb = rankMap.get(b.role) ?? 99;
    if (ra !== rb) return ra - rb;
    return a.avgTicket - b.avgTicket;
  });
}

export function computeProductPerformance(
  products: ProductRecord[],
  funnels: Funnel[],
): ProductPerformance[] {
  return products.map((product) => {
    const funnelIds = new Set<string>();
    let linkedNodesCount = 0;
    let salesCount = 0;
    let revenue = 0;

    for (const f of funnels) {
      const linkedInFunnel = f.nodes.filter((n) => n.productId === product.id);
      if (linkedInFunnel.length === 0) continue;
      funnelIds.add(f.id);
      linkedNodesCount += linkedInFunnel.length;

      const revenueNodesInFunnel = linkedInFunnel.filter((n) =>
        PRODUCT_REVENUE_NODE_SET.has(n.type),
      );
      const attributionNodes =
        revenueNodesInFunnel.length > 0 ? revenueNodesInFunnel : linkedInFunnel;

      for (const node of attributionNodes) {
        const qty =
          node.metrics.conversionRate > 0 && node.metrics.conversionRate < 100
            ? node.metrics.conversions || 0
            : node.metrics.conversions || node.metrics.visitors || 0;
        const rev =
          node.metrics.revenue > 0
            ? node.metrics.revenue
            : qty * (node.metrics.avgTicket ?? product.avgTicket ?? 0);
        salesCount += qty;
        revenue += rev;
      }
    }

    const ticket = product.avgTicket || 0;
    const unitCost = product.unitCost || 0;
    const netMarginPct =
      ticket > 0 ? Number((((ticket - unitCost) / ticket) * 100).toFixed(1)) : 0;

    return {
      product,
      salesCount: Math.round(salesCount),
      revenue: Math.round(revenue),
      netMarginPct,
      linkedFunnelsCount: funnelIds.size,
      linkedFunnelIds: Array.from(funnelIds),
      linkedNodesCount,
    };
  });
}

export function computeBrandPerformance(
  brands: BrandRecord[],
  products: ProductRecord[],
  funnels: Funnel[],
  companies: CompanyRecord[] = [],
): BrandPerformance[] {
  const companyMap = new Map(companies.map((c) => [c.id, c.name]));
  const productPerfs = computeProductPerformance(products, funnels);

  return brands.map((brand) => {
    const brandFunnels = funnels.filter((f) => f.brandId === brand.id);
    const brandProducts = productPerfs.filter((p) => p.product.brandId === brand.id);

    let totalTraffic = 0;
    let totalPurchases = 0;
    let totalCost = 0;
    let totalRevenue = 0;

    for (const f of brandFunnels) {
      const kpis = computeFunnelKPIs(f);
      totalTraffic += kpis.totalTraffic;
      totalPurchases += kpis.totalPurchases;
      totalCost += kpis.totalCost;
      totalRevenue += kpis.totalRevenue;
    }

    const profit = totalRevenue - totalCost;
    const roas = totalCost > 0 ? Number((totalRevenue / totalCost).toFixed(2)) : 0;

    return {
      brand,
      companyName: companyMap.get(brand.companyId) ?? 'Empresa',
      productsCount: brandProducts.length,
      funnelsCount: brandFunnels.length,
      activeFunnelsCount: brandFunnels.filter((f) => f.status === 'ativo').length,
      totalTraffic,
      totalPurchases,
      totalCost,
      totalRevenue,
      profit,
      roas,
      productPerformances: brandProducts,
    };
  });
}

export function computeCompanyPerformance(
  companies: CompanyRecord[],
  brands: BrandRecord[],
  products: ProductRecord[],
  funnels: Funnel[],
): CompanyPerformance[] {
  const brandPerfs = computeBrandPerformance(brands, products, funnels, companies);

  return companies.map((company) => {
    const compBrands = brandPerfs.filter((bp) => bp.brand.companyId === company.id);
    const compProducts = products.filter((p) => p.companyId === company.id);
    const compFunnels = funnels.filter((f) => f.companyId === company.id);

    let totalTraffic = 0;
    let totalPurchases = 0;
    let totalCost = 0;
    let totalRevenue = 0;

    for (const f of compFunnels) {
      const kpis = computeFunnelKPIs(f);
      totalTraffic += kpis.totalTraffic;
      totalPurchases += kpis.totalPurchases;
      totalCost += kpis.totalCost;
      totalRevenue += kpis.totalRevenue;
    }

    const profit = totalRevenue - totalCost;
    const roas = totalCost > 0 ? Number((totalRevenue / totalCost).toFixed(2)) : 0;

    return {
      company,
      brandsCount: compBrands.length,
      productsCount: compProducts.length,
      funnelsCount: compFunnels.length,
      activeFunnelsCount: compFunnels.filter((f) => f.status === 'ativo').length,
      totalTraffic,
      totalPurchases,
      totalCost,
      totalRevenue,
      profit,
      roas,
      brandPerformances: compBrands,
    };
  });
}

// ============================================================================
// 1. Unit Economics over Value Ladder (LTV, CAC, Payback, Net Margin)
// ============================================================================
export interface ValueLadderEconomicsTier {
  role: string;
  revenue: number;
  unitCostTotal: number;
  netRevenue: number;
  salesCount: number;
  sharePct: number;
}

export interface UnitEconomicsSummary {
  totalCustomers: number;
  totalAdSpend: number;
  grossRevenue: number;
  platformAndUnitCosts: number;
  netRevenue: number;
  netProfit: number;
  netMarginPct: number;
  frontEndTicket: number;
  ltv: number;
  cac: number;
  ltvCacRatio: number;
  paybackDays: number;
  breakEvenCpa: number;
  ladderMultiplier: number;
  tiers: ValueLadderEconomicsTier[];
}

export function computeUnitEconomics(
  funnels: Funnel[],
  products: ProductRecord[] = [],
  platformFeePct = 6.9,
): UnitEconomicsSummary {
  const prodPerfs = computeProductPerformance(products, funnels);
  const productById = new Map(products.map((p) => [p.id, p]));

  let totalCustomers = 0;
  let totalAdSpend = 0;
  let grossRevenue = 0;
  let frontEndRevenue = 0;
  let frontEndOrders = 0;
  let explicitUnitCosts = 0;
  let costedRevenue = 0;

  const tierMap = new Map<string, { revenue: number; unitCostTotal: number; salesCount: number }>();

  for (const f of funnels) {
    const kpis = computeFunnelKPIs(f);
    totalCustomers += kpis.totalPurchases;
    totalAdSpend += kpis.totalCost;
    grossRevenue += kpis.totalRevenue;

    for (const node of f.nodes) {
      if (node.type === 'refund_chargeback') continue;
      if (!PRODUCT_REVENUE_NODE_SET.has(node.type)) continue;
      const qty =
        node.metrics.conversionRate > 0 && node.metrics.conversionRate < 100
          ? node.metrics.conversions || 0
          : node.metrics.conversions || node.metrics.visitors || 0;
      const rev = node.metrics.revenue || 0;
      if (rev <= 0 && qty <= 0) continue;

      const prod = node.productId ? productById.get(node.productId) : undefined;
      const tierKey = prod?.role ?? (node.type === 'order_bump'
        ? 'order_bump'
        : node.type === 'upsell'
          ? 'upsell'
          : node.type === 'downsell'
            ? 'downsell'
            : node.type === 'subscription_mrr'
              ? 'recurring'
              : node.type === 'contract_won'
                ? 'high_ticket'
                : 'core');

      const unitCostTotal = prod?.unitCost !== undefined ? prod.unitCost * qty : rev * (platformFeePct / 100);
      if (prod?.unitCost !== undefined) {
        explicitUnitCosts += prod.unitCost * qty;
        costedRevenue += rev;
      }

      if (tierKey === 'core' || tierKey === 'entry' || tierKey === 'lead_magnet') {
        frontEndRevenue += rev;
        frontEndOrders += qty;
      }

      const prev = tierMap.get(tierKey) ?? { revenue: 0, unitCostTotal: 0, salesCount: 0 };
      tierMap.set(tierKey, {
        revenue: prev.revenue + rev,
        unitCostTotal: prev.unitCostTotal + unitCostTotal,
        salesCount: prev.salesCount + qty,
      });
    }
  }

  // Fallback for products linked only across unlinked funnels
  const uncostedRevenue = Math.max(0, grossRevenue - costedRevenue);
  const platformAndUnitCosts = Math.round(explicitUnitCosts + uncostedRevenue * (platformFeePct / 100));
  const netRevenue = Math.max(0, Math.round(grossRevenue - platformAndUnitCosts));
  const netProfit = Math.round(netRevenue - totalAdSpend);
  const netMarginPct = grossRevenue > 0 ? Number(((netProfit / grossRevenue) * 100).toFixed(1)) : 0;

  // Avoid double counting if prodPerfs had extra info; customers count uses funnel primary purchases
  const effectiveCustomers = Math.max(totalCustomers, prodPerfs.reduce((m, p) => Math.max(m, p.salesCount), 0));
  const cac = effectiveCustomers > 0 ? Number((totalAdSpend / effectiveCustomers).toFixed(2)) : 0;
  const ltv = effectiveCustomers > 0 ? Number((netRevenue / effectiveCustomers).toFixed(2)) : 0;
  const frontEndTicket = frontEndOrders > 0 ? Number((frontEndRevenue / frontEndOrders).toFixed(2)) : ltv;
  const ltvCacRatio = cac > 0 ? Number((ltv / cac).toFixed(2)) : 0;
  const ladderMultiplier = frontEndTicket > 0 ? Number((ltv / frontEndTicket).toFixed(2)) : 1;
  const paybackDays =
    ltv > 0 && cac > 0
      ? cac <= frontEndTicket
        ? Math.max(1, Math.round((cac / Math.max(frontEndTicket, 1)) * 7))
        : Math.min(365, Math.round((cac / Math.max(ltv / 90, 1))))
      : 0;

  const tiers: ValueLadderEconomicsTier[] = VALUE_LADDER_ROLE_ORDER.filter((role) => tierMap.has(role)).map((role) => {
    const t = tierMap.get(role)!;
    return {
      role,
      revenue: Math.round(t.revenue),
      unitCostTotal: Math.round(t.unitCostTotal),
      netRevenue: Math.max(0, Math.round(t.revenue - t.unitCostTotal)),
      salesCount: Math.round(t.salesCount),
      sharePct: grossRevenue > 0 ? Number(((t.revenue / grossRevenue) * 100).toFixed(1)) : 0,
    };
  });

  return {
    totalCustomers: Math.round(effectiveCustomers),
    totalAdSpend: Math.round(totalAdSpend),
    grossRevenue: Math.round(grossRevenue),
    platformAndUnitCosts,
    netRevenue,
    netProfit,
    netMarginPct,
    frontEndTicket: Math.round(frontEndTicket),
    ltv: Math.round(ltv),
    cac: Math.round(cac),
    ltvCacRatio,
    paybackDays,
    breakEvenCpa: Math.round(ltv),
    ladderMultiplier,
    tiers,
  };
}

// ============================================================================
// 2. Bottleneck R$ Impact Prioritizer (Top 3 Levers)
// ============================================================================
export interface BottleneckLever {
  funnelId: string;
  funnelName: string;
  edgeId: string;
  fromNodeId: string;
  fromLabel: string;
  toNodeId: string;
  toLabel: string;
  currentRate: number;
  targetRate: number;
  sourceVolume: number;
  extraVisitors: number;
  estimatedRevenueLift: number;
  recommendation: string;
}

export function computeBottleneckRevenueImpact(
  funnel: Funnel,
  liftPoints = 10,
): BottleneckLever[] {
  const nodeMap = new Map(funnel.nodes.map((n) => [n.id, n]));
  const baseKpis = computeFunnelKPIs(funnel);
  const nonLeverDestinations = new Set<string>([
    'downsell',
    'opt_out',
    'delivery_failed',
    'wa_no_reply',
    'pix_expired',
    'refund_chargeback',
    'lead_lost',
    'no_show',
    'checkout_abandon',
    'card_declined',
  ]);

  const levers: BottleneckLever[] = [];

  for (const edge of funnel.edges) {
    const src = nodeMap.get(edge.source);
    const dst = nodeMap.get(edge.target);
    if (!src || !dst) continue;
    if (src.metrics.visitors < 10) continue;
    if (nonLeverDestinations.has(dst.type) || edge.edgeKind === 'negative') continue;
    if (edge.conversionRate >= 92) continue;

    const targetRate = Number(Math.min(95, edge.conversionRate + liftPoints).toFixed(1));
    const deltaPts = targetRate - edge.conversionRate;
    if (deltaPts <= 0) continue;

    // Simulate exact revenue impact by raising this edge's conversion rate
    const modifiedEdges = funnel.edges.map((e) =>
      e.id === edge.id ? { ...e, conversionRate: targetRate } : e,
    );
    const sim = simulateFunnelFlow(funnel.nodes, modifiedEdges);
    const simKpis = computeFunnelKPIs({ nodes: sim.nodes, edges: sim.edges });
    const simLift = Math.round(simKpis.totalRevenue - baseKpis.totalRevenue);

    // Fallback proportional estimate if edge feeds an unlinked ticket node
    const extraVisitors = Math.round((src.metrics.visitors * deltaPts) / 100);
    const fallbackLift =
      baseKpis.totalTraffic > 0 && baseKpis.totalRevenue > 0
        ? Math.round((baseKpis.totalRevenue * (deltaPts / Math.max(edge.conversionRate, 1))) * 0.65)
        : 0;
    const estimatedRevenueLift = simLift > 0 ? simLift : fallbackLift;
    if (estimatedRevenueLift <= 0) continue;

    const recommendation =
      dst.type === 'checkout' || src.type === 'checkout'
        ? 'Reduzir fricção no checkout, adicionar Pix imediato e prova social próxima ao botão.'
        : dst.type === 'purchase' || dst.type === 'assisted_sale'
          ? 'Ativar recuperação D+0 no WhatsApp e oferecer condição de parcelamento/Pix.'
          : src.type.includes('whatsapp') || dst.type.includes('whatsapp')
            ? 'Testar abertura mais curta e CTA único sem link frio no primeiro toque.'
            : src.type === 'vsl' || dst.type === 'vsl'
              ? 'Fortalecer os primeiros 60s da VSL e alinhar promessa com o criativo de entrada.'
              : 'Criar teste A/B de promessa, velocidade de carregamento e clareza da próxima ação.';

    levers.push({
      funnelId: funnel.id,
      funnelName: funnel.name,
      edgeId: edge.id,
      fromNodeId: src.id,
      fromLabel: src.label,
      toNodeId: dst.id,
      toLabel: dst.label,
      currentRate: edge.conversionRate,
      targetRate,
      sourceVolume: src.metrics.visitors,
      extraVisitors,
      estimatedRevenueLift,
      recommendation,
    });
  }

  return levers.sort((a, b) => b.estimatedRevenueLift - a.estimatedRevenueLift);
}

// ============================================================================
// 3. "E se?" Scenario Simulator + Team Capacity Planner
// ============================================================================
export interface ScenarioSimInput {
  budgetMultiplier: number; // e.g., 1.0 = current, 2.0 = 2x spend
  conversionBoostPct: number; // e.g., +15% relative lift across funnel pages
  ticketBoostPct: number; // e.g., +10% avg ticket / bump / upsell lift
  platformFeePct?: number;
  leadsPerSdrMonth?: number;
  callsPerCloserMonth?: number;
}

export interface ScenarioSimResult {
  traffic: number;
  leads: number;
  purchases: number;
  cost: number;
  grossRevenue: number;
  netRevenue: number;
  profit: number;
  roas: number;
  cpa: number;
  cpl: number;
  breakEvenCpa: number;
  sdrsNeeded: number;
  closersNeeded: number;
  revenueDelta: number;
  profitDelta: number;
}

export function computeScenarioSimulation(
  funnel: Funnel,
  input: ScenarioSimInput,
): ScenarioSimResult {
  const baseKpis = computeFunnelKPIs(funnel);
  const feePct = input.platformFeePct ?? 6.9;
  const leadsPerSdr = Math.max(10, input.leadsPerSdrMonth ?? 180);
  const callsPerCloser = Math.max(5, input.callsPerCloserMonth ?? 45);

  const budgetMult = Math.max(0.2, input.budgetMultiplier);
  const convMult = Math.max(0.3, 1 + input.conversionBoostPct / 100);
  const ticketMult = Math.max(0.3, 1 + input.ticketBoostPct / 100);

  const traffic = Math.round(baseKpis.totalTraffic * budgetMult);
  const cost = Math.round(baseKpis.totalCost * budgetMult);
  const leads = Math.round(baseKpis.totalLeads * budgetMult * Math.sqrt(convMult));
  const purchases = Math.max(0, Math.round(baseKpis.totalPurchases * budgetMult * convMult));
  const grossRevenue = Math.round(baseKpis.totalRevenue * budgetMult * convMult * ticketMult);
  const netRevenue = Math.round(grossRevenue * (1 - feePct / 100));
  const profit = Math.round(netRevenue - cost);
  const roas = cost > 0 ? Number((grossRevenue / cost).toFixed(2)) : 0;
  const cpa = purchases > 0 ? Math.round(cost / purchases) : 0;
  const cpl = leads > 0 ? Math.round(cost / leads) : 0;
  const breakEvenCpa = purchases > 0 ? Math.round(netRevenue / purchases) : Math.round(baseKpis.acv * ticketMult);

  const effectiveLeadsForCapacity = leads > 0 ? leads : Math.round(traffic * 0.08);
  const sdrsNeeded = Math.max(1, Math.ceil(effectiveLeadsForCapacity / leadsPerSdr));
  const qualifiedCalls = Math.max(purchases * 2, Math.round(effectiveLeadsForCapacity * 0.22));
  const closersNeeded = Math.max(1, Math.ceil(qualifiedCalls / callsPerCloser));

  return {
    traffic,
    leads,
    purchases,
    cost,
    grossRevenue,
    netRevenue,
    profit,
    roas,
    cpa,
    cpl,
    breakEvenCpa,
    sdrsNeeded,
    closersNeeded,
    revenueDelta: grossRevenue - Math.round(baseKpis.totalRevenue),
    profitDelta: profit - Math.round(baseKpis.totalRevenue * (1 - feePct / 100) - baseKpis.totalCost),
  };
}

// ============================================================================
// 4. Statistical A/B Significance Calculator (Two-Proportion Z-Test)
// ============================================================================
function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const prob =
    d *
    t *
    (0.3193815 +
      t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - prob : prob;
}

export interface AbTestEvaluation {
  rateA: number;
  rateB: number;
  relativeLiftPct: number;
  zScore: number;
  pValue: number;
  confidencePct: number;
  expectedLossPct: number;
  requiredSamplePerVariant: number;
  sampleProgressPct: number;
  winner: 'A' | 'B' | 'inconclusive';
  canStop: boolean;
  stoppingRuleMessage: string;
}

export function computeAbTestSignificance(input: {
  visitorsA: number;
  conversionsA: number;
  visitorsB: number;
  conversionsB: number;
  mdePct?: number;
}): AbTestEvaluation {
  const nA = Math.max(0, input.visitorsA);
  const xA = Math.min(nA, Math.max(0, input.conversionsA));
  const nB = Math.max(0, input.visitorsB);
  const xB = Math.min(nB, Math.max(0, input.conversionsB));
  const mdeRel = Math.max(0.05, (input.mdePct ?? 15) / 100);

  const pA = nA > 0 ? xA / nA : 0;
  const pB = nB > 0 ? xB / nB : 0;
  const pPool = nA + nB > 0 ? (xA + xB) / (nA + nB) : 0;

  const baseline = Math.max(0.005, Math.min(0.95, pA || 0.05));
  const target = Math.min(0.99, baseline * (1 + mdeRel));
  const zAlpha = 1.96; // 95% two-sided
  const zBeta = 0.84; // 80% power
  const diff = Math.max(0.0001, Math.abs(target - baseline));
  const requiredSamplePerVariant = Math.min(
    250000,
    Math.max(
      100,
      Math.ceil(
        (Math.pow(zAlpha + zBeta, 2) * (baseline * (1 - baseline) + target * (1 - target))) /
          (diff * diff),
      ),
    ),
  );

  const minN = Math.min(nA, nB);
  const sampleProgressPct = Number(Math.min(100, (minN / requiredSamplePerVariant) * 100).toFixed(1));

  if (nA < 20 || nB < 20 || pPool <= 0 || pPool >= 1) {
    return {
      rateA: Number((pA * 100).toFixed(2)),
      rateB: Number((pB * 100).toFixed(2)),
      relativeLiftPct: pA > 0 ? Number((((pB - pA) / pA) * 100).toFixed(1)) : 0,
      zScore: 0,
      pValue: 1,
      confidencePct: 0,
      expectedLossPct: Number((Math.max(pA, pB, 0.01) * 100).toFixed(2)),
      requiredSamplePerVariant,
      sampleProgressPct,
      winner: 'inconclusive',
      canStop: false,
      stoppingRuleMessage: `Amostra insuficiente (${minN} / ${requiredSamplePerVariant} por variante). Mantenha o teste rodando.`,
    };
  }

  const se = Math.sqrt(pPool * (1 - pPool) * (1 / nA + 1 / nB));
  const zScore = se > 0 ? (pB - pA) / se : 0;
  const pValue = Number((2 * (1 - normalCdf(Math.abs(zScore)))).toFixed(4));
  const confidencePct = Number(((1 - pValue) * 100).toFixed(1));
  const probBBeatsA = normalCdf(zScore);
  const expectedLossPct = Number(
    (Math.abs(pB - pA) * (pB >= pA ? 1 - probBBeatsA : probBBeatsA) * 100).toFixed(2),
  );
  const relativeLiftPct = pA > 0 ? Number((((pB - pA) / pA) * 100).toFixed(1)) : 0;

  let winner: 'A' | 'B' | 'inconclusive' = 'inconclusive';
  if (confidencePct >= 95 && minN >= Math.min(200, requiredSamplePerVariant * 0.4)) {
    winner = pB >= pA ? 'B' : 'A';
  }

  const canStop = winner !== 'inconclusive' && minN >= Math.min(requiredSamplePerVariant, 250);
  const stoppingRuleMessage =
    winner === 'B'
      ? `Variação B venceu com ${confidencePct}% de confiança (+${relativeLiftPct}%). Pode encerrar e publicar.`
      : winner === 'A'
        ? `Controle A venceu com ${confidencePct}% de confiança. Descarte a variação B.`
        : sampleProgressPct >= 100
          ? `Amostra completa sem vencedor claro (${confidencePct}%). Considere empate técnico ou novo teste maior.`
          : `Em andamento (${sampleProgressPct}% da amostra). Não pare antes de atingir ${requiredSamplePerVariant} visitas/variante.`;

  return {
    rateA: Number((pA * 100).toFixed(2)),
    rateB: Number((pB * 100).toFixed(2)),
    relativeLiftPct,
    zScore: Number(zScore.toFixed(2)),
    pValue,
    confidencePct,
    expectedLossPct,
    requiredSamplePerVariant,
    sampleProgressPct,
    winner,
    canStop,
    stoppingRuleMessage,
  };
}

// ============================================================================
// 5. Visual Graph Diff (Draft vs. Published / Version Comparison)
// ============================================================================
export interface GraphDiffSummary {
  addedNodes: string[];
  removedNodes: string[];
  modifiedNodes: string[];
  addedEdgesCount: number;
  removedEdgesCount: number;
  totalChanges: number;
}

export function computeGraphDiff(
  baseNodes: FunnelNode[],
  baseEdges: FunnelEdge[],
  nextNodes: FunnelNode[],
  nextEdges: FunnelEdge[],
): GraphDiffSummary {
  const baseMap = new Map(baseNodes.map((n) => [n.id, n]));
  const nextMap = new Map(nextNodes.map((n) => [n.id, n]));

  const addedNodes = nextNodes.filter((n) => !baseMap.has(n.id)).map((n) => n.label);
  const removedNodes = baseNodes.filter((n) => !nextMap.has(n.id)).map((n) => n.label);
  const modifiedNodes: string[] = [];

  for (const n of nextNodes) {
    const prev = baseMap.get(n.id);
    if (!prev) continue;
    const changed =
      prev.label !== n.label ||
      prev.type !== n.type ||
      prev.productId !== n.productId ||
      prev.metrics.avgTicket !== n.metrics.avgTicket ||
      prev.metrics.conversionRate !== n.metrics.conversionRate ||
      prev.metrics.cost !== n.metrics.cost ||
      (prev.whatsappConfig?.exactMessage ?? '') !== (n.whatsappConfig?.exactMessage ?? '');
    if (changed) modifiedNodes.push(n.label);
  }

  const baseEdgeKeys = new Set(baseEdges.map((e) => `${e.source}->${e.target}:${e.conversionRate}`));
  const nextEdgeKeys = new Set(nextEdges.map((e) => `${e.source}->${e.target}:${e.conversionRate}`));
  let addedEdgesCount = 0;
  let removedEdgesCount = 0;
  for (const k of nextEdgeKeys) if (!baseEdgeKeys.has(k)) addedEdgesCount += 1;
  for (const k of baseEdgeKeys) if (!nextEdgeKeys.has(k)) removedEdgesCount += 1;

  return {
    addedNodes,
    removedNodes,
    modifiedNodes,
    addedEdgesCount,
    removedEdgesCount,
    totalChanges: addedNodes.length + removedNodes.length + modifiedNodes.length + addedEdgesCount + removedEdgesCount,
  };
}

// ============================================================================
// 6. Leak Map (Volume x Lost Revenue), SLA Breaches & Lead Path Spotlight
// ============================================================================
export interface EdgeLeakMetric {
  edgeId: string;
  lostLeads: number;
  lostRevenue: number;
  hasRealTicket: boolean;
  ticketSource: 'product' | 'node' | 'funnel_avg' | 'missing';
  volume: number;
  strokeWidth: number;
  isTopLeak: boolean;
  leakRank: number | null; // 1, 2, or 3 for top 3 leaks
}

export function computeLeakMapMetrics(
  nodes: FunnelNode[],
  edges: FunnelEdge[],
  products: ProductRecord[] = [],
): {
  byEdgeId: Map<string, EdgeLeakMetric>;
  topLeakEdgeIds: string[];
  totalLeakedRevenue: number;
  hasAnyRealTicket: boolean;
} {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const productById = new Map(products.map((p) => [p.id, p]));

  const resolveNodeTicket = (node: FunnelNode): { value: number; source: 'product' | 'node' } | null => {
    if (node.productId) {
      const prod = productById.get(node.productId);
      if (prod && prod.avgTicket > 0) return { value: prod.avgTicket, source: 'product' };
    }
    if (node.metrics.avgTicket && node.metrics.avgTicket > 0) {
      return { value: node.metrics.avgTicket, source: 'node' };
    }
    if (node.metrics.revenue > 0 && node.metrics.conversions > 0) {
      return { value: node.metrics.revenue / node.metrics.conversions, source: 'node' };
    }
    return null;
  };

  const realTickets = nodes
    .map((n) => resolveNodeTicket(n)?.value ?? 0)
    .filter((t) => t > 0);
  const funnelAvgTicket =
    realTickets.length > 0
      ? realTickets.reduce((a, b) => a + b, 0) / realTickets.length
      : 0;
  const hasAnyRealTicket = funnelAvgTicket > 0;

  const maxVolume = Math.max(
    1,
    ...edges.map((e) => Math.max(e.volume || 0, nodeMap.get(e.source)?.metrics.visitors || 0)),
  );

  const nonLeakTargetTypes = new Set<NodeTypeId>([
    'downsell',
    'opt_out',
    'delivery_failed',
    'msg_blocked',
    'msg_spam',
    'lead_lost',
    'refund_chargeback',
  ]);

  const raw: Array<{
    edgeId: string;
    lostLeads: number;
    lostRevenue: number;
    hasRealTicket: boolean;
    ticketSource: EdgeLeakMetric['ticketSource'];
    volume: number;
    strokeWidth: number;
    eligible: boolean;
  }> = [];

  for (const edge of edges) {
    const src = nodeMap.get(edge.source);
    const dst = nodeMap.get(edge.target);
    if (!src || !dst) continue;
    const srcVol = Math.max(src.metrics.visitors || 0, edge.volume || 0);
    const passed = edge.volume > 0 ? edge.volume : Math.round((srcVol * edge.conversionRate) / 100);
    const lostLeads = Math.max(0, srcVol - passed);

    const directTicket = resolveNodeTicket(dst);
    const ticketValue = directTicket?.value ?? funnelAvgTicket;
    const ticketSource: EdgeLeakMetric['ticketSource'] = directTicket
      ? directTicket.source
      : funnelAvgTicket > 0
        ? 'funnel_avg'
        : 'missing';

    const eligible =
      srcVol >= 5 &&
      !nonLeakTargetTypes.has(dst.type) &&
      edge.edgeKind !== 'negative' &&
      edge.conversionRate < 98;
    const lostRevenue = eligible && ticketValue > 0 ? Math.round(lostLeads * ticketValue * 0.25) : 0;
    const volumeRatio = Math.min(1, Math.max(0, passed / maxVolume));
    const strokeWidth = Number((1.5 + volumeRatio * 4.5).toFixed(2));
    raw.push({
      edgeId: edge.id,
      lostLeads,
      lostRevenue,
      hasRealTicket: ticketValue > 0,
      ticketSource,
      volume: passed,
      strokeWidth,
      eligible,
    });
  }

  const ranked = [...raw]
    .filter((r) => r.eligible && (hasAnyRealTicket ? r.lostRevenue > 0 : r.lostLeads > 0))
    .sort((a, b) => (hasAnyRealTicket ? b.lostRevenue - a.lostRevenue : b.lostLeads - a.lostLeads))
    .slice(0, 3);
  const rankMap = new Map(ranked.map((r, i) => [r.edgeId, i + 1]));

  const byEdgeId = new Map<string, EdgeLeakMetric>();
  let totalLeakedRevenue = 0;
  for (const r of raw) {
    const rank = rankMap.get(r.edgeId) ?? null;
    if (rank !== null) totalLeakedRevenue += r.lostRevenue;
    byEdgeId.set(r.edgeId, {
      edgeId: r.edgeId,
      lostLeads: r.lostLeads,
      lostRevenue: r.lostRevenue,
      hasRealTicket: r.hasRealTicket,
      ticketSource: r.ticketSource,
      volume: r.volume,
      strokeWidth: r.strokeWidth,
      isTopLeak: rank !== null,
      leakRank: rank,
    });
  }

  return {
    byEdgeId,
    topLeakEdgeIds: ranked.map((r) => r.edgeId),
    totalLeakedRevenue,
    hasAnyRealTicket,
  };
}

export function computeStalledLeadsByNode(
  nodes: FunnelNode[],
  leads: LeadRecord[] = [],
  nowMs = Date.now(),
): Map<string, LeadRecord[]> {
  const result = new Map<string, LeadRecord[]>();
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  for (const lead of leads) {
    if (lead.stageStatus === 'ganho' || lead.stageStatus === 'perdido') continue;
    const node = nodeMap.get(lead.currentNodeId);
    if (!node?.slaConfig?.alertEnabled || !node.slaConfig.maxMinutes) continue;
    const refTs = new Date(lead.updatedAt || lead.createdAt).getTime();
    if (Number.isNaN(refTs)) continue;
    const elapsedMinutes = (nowMs - refTs) / 60000;
    if (elapsedMinutes > node.slaConfig.maxMinutes) {
      const list = result.get(node.id) ?? [];
      list.push(lead);
      result.set(node.id, list);
    }
  }
  return result;
}

export interface LeadPathResult {
  nodeIds: Set<string>;
  edgeIds: Set<string>;
  orderedNodes: FunnelNode[];
  currentNode: FunnelNode | null;
  timeStuckMinutes: number;
  slaBreached: boolean;
  recommendedNextStep: string;
  scriptText: string;
}

export function computeLeadPath(
  lead: LeadRecord,
  nodes: FunnelNode[],
  edges: FunnelEdge[],
  nowMs = Date.now(),
): LeadPathResult {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const currentNode = nodeMap.get(lead.currentNodeId) ?? null;
  const nodeIds = new Set<string>();
  const edgeIds = new Set<string>();
  const orderedIds: string[] = [];

  if (currentNode) {
    const incomingByTarget = new Map<string, FunnelEdge[]>();
    for (const e of edges) {
      const list = incomingByTarget.get(e.target) ?? [];
      list.push(e);
      incomingByTarget.set(e.target, list);
    }

    const queue: string[] = [currentNode.id];
    nodeIds.add(currentNode.id);

    while (queue.length > 0) {
      const curr = queue.shift()!;
      orderedIds.unshift(curr);
      for (const e of incomingByTarget.get(curr) ?? []) {
        edgeIds.add(e.id);
        if (!nodeIds.has(e.source) && nodeMap.has(e.source)) {
          nodeIds.add(e.source);
          queue.push(e.source);
        }
      }
    }
  }

  const orderedNodes = orderedIds
    .map((id) => nodeMap.get(id))
    .filter((n): n is FunnelNode => Boolean(n));

  const refTs = new Date(lead.updatedAt || lead.createdAt).getTime();
  const timeStuckMinutes = Number.isNaN(refTs) ? 0 : Math.max(0, Math.round((nowMs - refTs) / 60000));
  const maxSla = currentNode?.slaConfig?.alertEnabled ? currentNode.slaConfig.maxMinutes : 0;
  const slaBreached = Boolean(maxSla > 0 && timeStuckMinutes > maxSla);

  const recommendedNextStep =
    currentNode?.whatsappConfig?.nextStep ||
    currentNode?.slaConfig?.advanceCriteria ||
    (currentNode?.offerState?.fallbackAction && currentNode.offerState.fallbackAction !== 'none'
      ? `Plano B: ${currentNode.offerState.fallbackAction}`
      : 'Enviar retomada direta no WhatsApp e confirmar próximo passo.');

  const scriptText =
    currentNode?.slaConfig?.playbookScript ||
    currentNode?.whatsappConfig?.exactMessage ||
    `Oi ${lead.name.split(' ')[0] || 'tudo bem'}, vi que você está na etapa "${currentNode?.label ?? 'Funil'}". Posso te ajudar a avançar hoje?`;

  return {
    nodeIds,
    edgeIds,
    orderedNodes,
    currentNode,
    timeStuckMinutes,
    slaBreached,
    recommendedNextStep,
    scriptText,
  };
}



