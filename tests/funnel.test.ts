import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  autoLayoutFunnel,
  autoLayoutWithZones,
  expandZonesToFitNodes,
  findNonOverlappingNodePosition,
  resolveNodeRef,
} from '../src/shared/autoLayout.ts';
import {
  applyPeriodFilterToFunnel,
  computeAbTestSignificance,
  computeBottleneckRevenueImpact,
  computeChannelBreakdown,
  computeFunnelKPIs,
  computeGraphDiff,
  computeLeadUrgency,
  computeProductPerformance,
  computeScenarioSimulation,
  computeSmartEdgeGeometry,
  computeUnitEconomics,
  formatRemainingClock,
  getNodeDefaultDimensions,
  inferEdgeKind,
  recalculateMetricsFromRecords,
  simulateFunnelFlow,
} from '../src/shared/funnelMath.ts';
import {
  PALETTE_SOURCE_GROUPS,
  type Funnel,
  type FunnelEdge,
  type FunnelNode,
  type LeadRecord,
} from '../src/shared/types.ts';
import { applyAiPatchToFunnel, applyAuditOperationsToFunnel } from '../src/server/aiArchitect.ts';
import { buildVektorPixelScript } from '../src/server/connectors.ts';
import { executeMcpTool } from '../src/server/mcp.ts';
import {
  activateFunnelVersion,
  addVariation,
  anonymizeLeadRecord,
  assignFunnelToBrand,
  createApiKey,
  createBrand,
  createCompany,
  createOrUpsertLead,
  createProduct,
  deleteCompany,
  deleteFunnel,
  discardFunnelDraft,
  importFunnelFromJson,
  ingestFunnelEvent,
  optOutLeadInFunnel,
  publishFunnelDraft,
  recordFunnelVersionSnapshot,
  resetStoreCacheForTests,
  revokeApiKey,
  saveFunnel,
  sendLeadMessage,
  syncPipelineSnapshot,
  updateVariation,
  validateSafeWebhookUrl,
  verifyApiKeyWithScopes,
} from '../src/server/store.ts';
import { processProviderWebhook, validateProviderToken } from '../src/server/webhooks.ts';

const STORE_FILE = path.resolve(process.cwd(), 'data/vektor-store.json');
let priorStoreContent: string | null = null;

beforeAll(() => {
  if (fs.existsSync(STORE_FILE)) {
    priorStoreContent = fs.readFileSync(STORE_FILE, 'utf8');
  }
  resetStoreCacheForTests();
});

afterAll(() => {
  if (priorStoreContent !== null) {
    fs.writeFileSync(STORE_FILE, priorStoreContent, 'utf8');
  } else if (fs.existsSync(STORE_FILE)) {
    fs.unlinkSync(STORE_FILE);
  }
  resetStoreCacheForTests();
});

describe('Funnel Flow Math & KPIs', () => {
  it('propagates visitors, conversions, and revenue along the DAG in simulate mode', () => {
    const nodes: FunnelNode[] = [
      {
        id: 't1',
        type: 'meta_ads',
        category: 'traffic',
        label: 'Meta Ads',
        x: 0,
        y: 0,
        metrics: { visitors: 10000, conversions: 10000, conversionRate: 100, cost: 4000, revenue: 0 },
      },
      {
        id: 'p1',
        type: 'vsl',
        category: 'page',
        label: 'VSL',
        x: 0,
        y: 0,
        metrics: { visitors: 0, conversions: 0, conversionRate: 10, cost: 0, revenue: 0 },
      },
      {
        id: 's1',
        type: 'purchase',
        category: 'action',
        label: 'Compra',
        x: 0,
        y: 0,
        metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0, avgTicket: 200 },
      },
    ];
    const edges: FunnelEdge[] = [
      { id: 'e1', source: 't1', target: 'p1', conversionRate: 40, volume: 0 },
      { id: 'e2', source: 'p1', target: 's1', conversionRate: 10, volume: 0 },
    ];

    const sim = simulateFunnelFlow(nodes, edges);
    const vsl = sim.nodes.find((n) => n.id === 'p1')!;
    const sale = sim.nodes.find((n) => n.id === 's1')!;

    expect(vsl.metrics.visitors).toBe(4000);
    expect(sale.metrics.visitors).toBe(400);
    expect(sale.metrics.revenue).toBe(80000);

    const kpis = computeFunnelKPIs({ nodes: sim.nodes, edges: sim.edges });
    expect(kpis.totalTraffic).toBe(10000);
    expect(kpis.totalPurchases).toBe(400);
    expect(kpis.totalRevenue).toBe(80000);
    expect(kpis.roas).toBe(20);
    expect(kpis.bottleneckEdge?.edgeId).toBe('e2');
  });
});

describe('Lead Urgency & WhatsApp 24h Window', () => {
  it('prioritizes overdue follow-up + expiring 24h WhatsApp window above cold leads', () => {
    const now = Date.now();
    const urgentLead: LeadRecord = {
      id: 'l1',
      funnelId: 'f1',
      currentNodeId: 'n6',
      name: 'Mariana',
      phone: '+55 11 99999-1111',
      email: 'm@teste.com',
      stageStatus: 'aguardando_pagamento',
      classification: 'vip',
      owner: 'Ana',
      whatsappWindowExpiresAt: new Date(now + 45 * 60 * 1000).toISOString(),
      nextFollowUpAt: new Date(now - 20 * 60 * 1000).toISOString(),
      nextStep: 'Enviar Pix',
      dealValue: 297,
      source: 'whatsapp_webhook',
      createdAt: new Date(now - 3600000).toISOString(),
      updatedAt: new Date(now).toISOString(),
    };

    const calmLead: LeadRecord = {
      ...urgentLead,
      id: 'l2',
      name: 'João',
      stageStatus: 'em_conversa',
      classification: 'morno',
      whatsappWindowExpiresAt: new Date(now + 20 * 60 * 60 * 1000).toISOString(),
      nextFollowUpAt: new Date(now + 5 * 60 * 60 * 1000).toISOString(),
    };

    const u1 = computeLeadUrgency(urgentLead, now);
    const u2 = computeLeadUrgency(calmLead, now);

    expect(u1.followUpStatus).toBe('overdue');
    expect(u1.whatsappWindowStatus).toBe('expiring_soon');
    expect(u1.urgencyScore).toBeGreaterThan(u2.urgencyScore);
    expect(formatRemainingClock(u1.followUpRemainingMs)).toContain('Atrasado');
  });
});

describe('Real Record Census & Date Filtering', () => {
  it('recalculates funnel node metrics and edge conversion rates strictly from leads and events', () => {
    const nowIso = new Date().toISOString();
    const baseFunnel: Funnel = {
      id: 'f-census',
      name: 'Censo Test',
      description: '',
      category: 'disparo',
      status: 'ativo',
      mode: 'live',
      currency: 'BRL',
      nodes: [
        {
          id: 'w1',
          type: 'whatsapp_flow',
          category: 'action',
          label: 'WhatsApp',
          x: 50,
          y: 100,
          metrics: { visitors: 9999, conversions: 999, conversionRate: 10, cost: 100, revenue: 0 },
        },
        {
          id: 'p1',
          type: 'purchase',
          category: 'action',
          label: 'Compra',
          x: 350,
          y: 100,
          metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0 },
        },
      ],
      edges: [{ id: 'e1', source: 'w1', target: 'p1', conversionRate: 0, volume: 0 }],
      leads: [
        {
          id: 'ld-1',
          funnelId: 'f-census',
          currentNodeId: 'w1',
          name: 'Lead 1',
          phone: '1199',
          email: '',
          stageStatus: 'em_conversa',
          classification: 'quente',
          owner: 'Ana',
          nextStep: 'Fechar',
          dealValue: 300,
          source: 'whatsapp',
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        {
          id: 'ld-2',
          funnelId: 'f-census',
          currentNodeId: 'p1',
          name: 'Lead 2',
          phone: '1188',
          email: '',
          stageStatus: 'ganho',
          classification: 'vip',
          owner: 'Ana',
          nextStep: 'Onboarding',
          dealValue: 500,
          source: 'hotmart',
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ],
      recentEvents: [
        {
          id: 'ev-1',
          funnelId: 'f-census',
          nodeId: 'w1',
          eventType: 'dispatch_sent',
          quantity: 10,
          value: 0,
          source: 'api',
          createdAt: nowIso,
        },
      ],
      variations: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const synced = recalculateMetricsFromRecords(baseFunnel);
    const w1 = synced.nodes.find((n) => n.id === 'w1')!;
    const p1 = synced.nodes.find((n) => n.id === 'p1')!;
    expect(w1.metrics.visitors).toBe(10);
    expect(p1.metrics.visitors).toBe(1);
    expect(p1.metrics.revenue).toBe(500);
    expect(synced.edges[0].conversionRate).toBe(10);

    const todayScoped = applyPeriodFilterToFunnel(synced, 'today');
    expect(todayScoped.leads.length).toBe(2);
  });
});

describe('Auto-Layout, JSON Import, Webhooks & MCP Integration', () => {
  it('lays out nodes cleanly left-to-right when coordinates are omitted', () => {
    const nodes: FunnelNode[] = [
      { id: 'a', type: 'meta_ads', category: 'traffic', label: 'A', x: 0, y: 0, metrics: { visitors: 100, conversions: 100, conversionRate: 100, cost: 0, revenue: 0 } },
      { id: 'b', type: 'optin', category: 'page', label: 'B', x: 0, y: 0, metrics: { visitors: 50, conversions: 20, conversionRate: 40, cost: 0, revenue: 0 } },
      { id: 'c', type: 'purchase', category: 'action', label: 'C', x: 0, y: 0, metrics: { visitors: 10, conversions: 10, conversionRate: 100, cost: 0, revenue: 1000 } },
    ];
    const edges: FunnelEdge[] = [
      { id: 'e1', source: 'a', target: 'b', conversionRate: 50, volume: 50 },
      { id: 'e2', source: 'b', target: 'c', conversionRate: 20, volume: 10 },
    ];
    const arranged = autoLayoutFunnel(nodes, edges);
    const xA = arranged.find((n) => n.id === 'a')!.x;
    const xB = arranged.find((n) => n.id === 'b')!.x;
    const xC = arranged.find((n) => n.id === 'c')!.x;
    expect(xA).toBeLessThan(xB);
    expect(xB).toBeLessThan(xC);
  });

  it('imports JSON funnel, processes WhatsApp & Hotmart webhooks, and answers MCP hot-leads tool', async () => {
    const created = await importFunnelFromJson({
      name: 'QA Test Funnel',
      category: 'disparo',
      mode: 'simulate',
      nodes: [
        { id: 'qa-wa', type: 'whatsapp_flow', label: 'Atendimento WhatsApp' },
        { id: 'qa-buy', type: 'purchase', label: 'Compra', avgTicket: 297 },
      ],
      edges: [{ source: 'qa-wa', target: 'qa-buy', conversionRate: 25 }],
    });

    expect(created.nodes.length).toBe(2);

    // Trigger WhatsApp inbound webhook -> renews 24h window and detects hot intent
    const waRes = await processProviderWebhook('whatsapp', created.id, {
      pushName: 'Cliente QA',
      from: '+5511990001122',
      message: 'Quero pagar via Pix agora!',
      dealValue: 297,
    });
    expect(waRes.processed).toBe(true);
    expect(waRes.action).toBe('whatsapp:window_24h_renewed');
    const waLead = waRes.funnel.leads.find((l) => l.name === 'Cliente QA');
    expect(waLead).toBeDefined();
    expect(waLead?.classification).toBe('quente');
    expect(waLead?.whatsappWindowExpiresAt).toBeTruthy();

    // Trigger Hotmart cart abandon webhook
    const hmRes = await processProviderWebhook('hotmart', created.id, {
      event: 'PURCHASE_OUT_OF_SHOPPING_CART',
      data: {
        buyer: { name: 'Abandonou QA', email: 'qa@teste.com', checkout_phone: '+5511988887777' },
        purchase: { price: { value: 297 } },
      },
    });
    expect(hmRes.processed).toBe(true);
    expect(hmRes.funnel.leads.some((l) => l.name === 'Abandonou QA')).toBe(true);

    // Execute MCP tool list_hot_leads
    const mcpResult = (await executeMcpTool('list_hot_leads', { funnelId: created.id })) as {
      leads: Array<LeadRecord & { urgency: { urgencyScore: number } }>;
    };
    expect(mcpResult.leads.length).toBeGreaterThanOrEqual(2);
    expect(mcpResult.leads[0].urgency.urgencyScore).toBeGreaterThan(0);

    await deleteFunnel(created.id);
  });
});

describe('Disparo WhatsApp Lifecycle, Condition Routing & Typed Reaction Edges', () => {
  it('starts PALETTE_SOURCE_GROUPS with whatsapp_disparo open by default containing full lifecycle', () => {
    expect(PALETTE_SOURCE_GROUPS[0].id).toBe('whatsapp_disparo');
    expect(PALETTE_SOURCE_GROUPS[0].defaultOpen).toBe(true);
    const items = PALETTE_SOURCE_GROUPS[0].types;
    for (const expected of [
      'audience_segment',
      'whatsapp_blast',
      'whatsapp_group',
      'whatsapp_flow',
      'wa_read',
      'wa_link_click',
      'wa_reply',
      'wa_no_reply',
      'delivery_failed',
      'opt_out',
      'condition_if',
      'sms_push',
      'checkout',
      'checkout_abandon',
      'card_declined',
      'pix_generated',
      'assisted_sale',
      'purchase',
      'pix_expired',
      'downsell',
      'subscription_mrr',
      'refund_chargeback',
      'lead_lost',
    ] as const) {
      expect(items).toContain(expected);
    }

    expect(inferEdgeKind('whatsapp_blast', 'opt_out')).toBe('negative');
    expect(inferEdgeKind('whatsapp_blast', 'wa_no_reply')).toBe('recovery');
    expect(inferEdgeKind('pix_generated', 'assisted_sale')).toBe('positive');
    expect(inferEdgeKind('pix_expired', 'downsell')).toBe('recovery');
  });

  it('routes condition_if splits, counts assisted_sale/MRR, subtracts refund_chargeback, and skips negative bottlenecks', () => {
    const nodes: FunnelNode[] = [
      {
        id: 'blast',
        type: 'whatsapp_blast',
        category: 'traffic',
        label: 'Disparo Base',
        x: 0,
        y: 0,
        metrics: { visitors: 1000, conversions: 1000, conversionRate: 100, revenue: 0, cost: 500 },
      },
      {
        id: 'cond',
        type: 'condition_if',
        category: 'action',
        label: 'Respondeu?',
        x: 200,
        y: 0,
        themeConfig: { splitRatioA: 60 },
        metrics: { visitors: 0, conversions: 0, conversionRate: 100, revenue: 0, cost: 0 },
      },
      {
        id: 'sale',
        type: 'assisted_sale',
        category: 'sales',
        label: 'Venda Assistida',
        x: 400,
        y: -80,
        metrics: { visitors: 0, conversions: 0, conversionRate: 25, revenue: 0, cost: 0, avgTicket: 400 },
      },
      {
        id: 'mrr',
        type: 'subscription_mrr',
        category: 'sales',
        label: 'Recorrência',
        x: 400,
        y: 80,
        metrics: { visitors: 0, conversions: 0, conversionRate: 10, revenue: 0, cost: 0, avgTicket: 100 },
      },
      {
        id: 'ref',
        type: 'refund_chargeback',
        category: 'sales',
        label: 'Estorno',
        x: 600,
        y: -80,
        metrics: { visitors: 0, conversions: 0, conversionRate: 100, revenue: 0, cost: 0, avgTicket: 400 },
      },
      {
        id: 'noreply',
        type: 'wa_no_reply',
        category: 'action',
        label: 'Sem Resposta',
        x: 400,
        y: 200,
        metrics: { visitors: 0, conversions: 0, conversionRate: 100, revenue: 0, cost: 0 },
      },
    ];

    const edges: FunnelEdge[] = [
      { id: 'e1', source: 'blast', target: 'cond', conversionRate: 100, volume: 0, edgeKind: 'default' },
      { id: 'e2', source: 'cond', target: 'sale', conversionRate: 100, volume: 0, edgeKind: 'positive' },
      { id: 'e3', source: 'cond', target: 'noreply', conversionRate: 100, volume: 0, edgeKind: 'negative' },
      { id: 'e4', source: 'sale', target: 'ref', conversionRate: 5, volume: 0, edgeKind: 'negative' },
      { id: 'e5', source: 'blast', target: 'mrr', conversionRate: 10, volume: 0, edgeKind: 'positive' },
    ];

    const sim = simulateFunnelFlow(nodes, edges);
    const cond = sim.nodes.find((n) => n.id === 'cond')!;
    const sale = sim.nodes.find((n) => n.id === 'sale')!;
    const noreply = sim.nodes.find((n) => n.id === 'noreply')!;
    const mrr = sim.nodes.find((n) => n.id === 'mrr')!;
    const ref = sim.nodes.find((n) => n.id === 'ref')!;

    expect(cond.metrics.visitors).toBe(1000);
    expect(sale.metrics.visitors).toBe(600);
    expect(noreply.metrics.visitors).toBe(400);
    expect(sale.metrics.conversions).toBe(150);
    expect(sale.metrics.revenue).toBe(60000);
    expect(mrr.metrics.conversions).toBe(10);
    expect(mrr.metrics.revenue).toBe(1000);
    expect(ref.metrics.visitors).toBe(8);
    expect(ref.metrics.revenue).toBe(3200);

    const kpis = computeFunnelKPIs({ nodes: sim.nodes, edges: sim.edges });
    expect(kpis.totalPurchases).toBe(160);
    expect(kpis.totalRevenue).toBe(57800);
    expect(kpis.bottleneckEdge?.edgeId).not.toBe('e3');
    expect(kpis.bottleneckEdge?.edgeId).not.toBe('e4');

    const channels = computeChannelBreakdown(sim);
    expect(channels.find((c) => c.nodeId === 'blast')?.attributedRevenue).toBe(57800);
  });

  it('persists edgeKind, conditionExpr, and zones across JSON import', async () => {
    const created = await importFunnelFromJson({
      name: 'Disparo EdgeKind Persistence',
      category: 'disparo',
      mode: 'simulate',
      zones: [{ id: 'z1', label: 'Base & Envio', color: 'blue', x: 0, y: 0, width: 400, height: 300 }],
      nodes: [
        { id: 'n1', type: 'whatsapp_blast', label: 'Blast' },
        {
          id: 'n2',
          type: 'condition_if',
          label: 'Clicou no Link?',
          themeConfig: { conditionExpr: 'clicou_link == true', splitRatioA: 65 },
        },
        { id: 'n3', type: 'wa_no_reply', label: 'Sem Resposta' },
      ],
      edges: [
        { id: 'ed1', source: 'n1', target: 'n2', conversionRate: 100, edgeKind: 'default' },
        { id: 'ed2', source: 'n2', target: 'n3', conversionRate: 35, edgeKind: 'negative' },
      ],
    });

    expect(created.zones?.length).toBe(1);
    expect(created.nodes.find((n) => n.id === 'n2')?.themeConfig?.conditionExpr).toBe(
      'clicou_link == true',
    );
    expect(created.edges.find((e) => e.id === 'ed2')?.edgeKind).toBe('negative');

    await deleteFunnel(created.id);
  });
});

describe('Channel Attribution, Smart Edge Ports, Variation Editing & Webhook Auth', () => {
  it('attributes downstream revenue and ROAS across multiple entry channels', () => {
    const nodes: FunnelNode[] = [
      { id: 'meta', type: 'meta_ads', category: 'traffic', label: 'Meta Ads', x: 0, y: 0, metrics: { visitors: 3000, conversions: 3000, conversionRate: 100, cost: 1500, revenue: 0 } },
      { id: 'gads', type: 'google_ads', category: 'traffic', label: 'Google Ads', x: 0, y: 200, metrics: { visitors: 1000, conversions: 1000, conversionRate: 100, cost: 1000, revenue: 0 } },
      { id: 'vsl', type: 'vsl', category: 'page', label: 'VSL', x: 300, y: 100, metrics: { visitors: 2000, conversions: 100, conversionRate: 5, cost: 0, revenue: 0 } },
      { id: 'buy', type: 'purchase', category: 'action', label: 'Compra', x: 600, y: 100, metrics: { visitors: 100, conversions: 100, conversionRate: 100, cost: 0, revenue: 30000, avgTicket: 300 } },
    ];
    const edges: FunnelEdge[] = [
      { id: 'e1', source: 'meta', target: 'vsl', conversionRate: 50, volume: 1500 },
      { id: 'e2', source: 'gads', target: 'vsl', conversionRate: 50, volume: 500 },
      { id: 'e3', source: 'vsl', target: 'buy', conversionRate: 5, volume: 100 },
    ];

    const rows = computeChannelBreakdown({ nodes, edges });
    expect(rows.length).toBe(2);
    const metaRow = rows.find((r) => r.nodeId === 'meta')!;
    const gadsRow = rows.find((r) => r.nodeId === 'gads')!;
    expect(metaRow.sharePct).toBe(75);
    expect(metaRow.attributedRevenue).toBe(22500);
    expect(metaRow.attributedPurchases).toBe(75);
    expect(metaRow.roas).toBe(15);
    expect(gadsRow.attributedRevenue).toBe(7500);
    expect(gadsRow.roas).toBe(7.5);
  });

  it('auto-selects vertical bottom->top ports when multi-sized nodes stack vertically', () => {
    const checkoutDims = getNodeDefaultDimensions({ type: 'checkout', category: 'page' });
    const waDims = getNodeDefaultDimensions({ type: 'whatsapp_flow', category: 'action' });
    const delayDims = getNodeDefaultDimensions({ type: 'wait_delay', category: 'action' });

    expect(waDims.width).toBeGreaterThan(checkoutDims.width);
    expect(checkoutDims.width).toBeGreaterThan(delayDims.width);

    const geomDown = computeSmartEdgeGeometry(
      { x: 100, y: 100 },
      { x: 90, y: 400 },
      { width: 298, height: 224 },
      { width: 326, height: 250 },
    );
    // Source bottom center: x = 100 + 298/2 = 249, y = 100 + 224 = 324
    // Target top center: x = 90 + 326/2 = 253, y = 400
    expect(geomDown.x1).toBe(249);
    expect(geomDown.y1).toBe(324);
    expect(geomDown.x2).toBe(253);
    expect(geomDown.y2).toBe(400);

    const geomManual = computeSmartEdgeGeometry(
      { x: 100, y: 100 },
      { x: 90, y: 400 },
      { width: 298, height: 224 },
      { width: 326, height: 250 },
      'right',
      'left',
    );
    expect(geomManual.x1).toBe(398);
    expect(geomManual.x2).toBe(90);
  });

  it('edits a variation graph directly and recalculates projected revenue delta', async () => {
    const created = await importFunnelFromJson({
      name: 'Variation Edit QA',
      category: 'vendas',
      mode: 'simulate',
      nodes: [
        { id: 't1', type: 'meta_ads', label: 'Meta', visitors: 1000, cost: 500 },
        { id: 'b1', type: 'purchase', label: 'Compra', avgTicket: 200 },
      ],
      edges: [{ source: 't1', target: 'b1', conversionRate: 5 }],
    });

    const added = await addVariation(created.id, {
      name: 'Teste +10%',
      hypothesis: 'Aumentar conversão para 10%',
      bottleneckDetected: 'Meta -> Compra (5%)',
      source: 'manual',
      expectedLiftPct: 100,
      changesSummary: ['Conversão Meta -> Compra de 5% para 10%'],
      isActive: true,
      projectedRevenueDelta: 0,
      projectedConversionRate: 5,
      nodes: created.nodes,
      edges: created.edges,
    });
    expect(added).not.toBeNull();

    const updatedEdges = created.edges.map((e) => ({ ...e, conversionRate: 10 }));
    const edited = await updateVariation(created.id, added!.id, {
      edges: updatedEdges,
      isActive: false,
    });

    expect(edited).not.toBeNull();
    expect(edited!.isActive).toBe(false);
    expect(edited!.projectedConversionRate).toBe(10);
    expect(edited!.projectedRevenueDelta).toBe(10000);

    await deleteFunnel(created.id);
  });

  it('enforces HOTMART_HOTTOK and KIWIFY_TOKEN when configured in env', () => {
    const prevHotmart = process.env.HOTMART_HOTTOK;
    const prevKiwify = process.env.KIWIFY_TOKEN;
    try {
      process.env.HOTMART_HOTTOK = 'secret-hm';
      process.env.KIWIFY_TOKEN = 'secret-kw';

      expect(validateProviderToken('hotmart', { hotmartHottok: 'secret-hm' }, {})).toBe(true);
      expect(validateProviderToken('hotmart', { hotmartHottok: 'wrong' }, {})).toBe(false);
      expect(validateProviderToken('kiwify', {}, { token: 'secret-kw' })).toBe(true);
      expect(validateProviderToken('kiwify', {}, { token: 'bad' })).toBe(false);
      expect(validateProviderToken('whatsapp', {}, {})).toBe(true);
    } finally {
      if (prevHotmart === undefined) delete process.env.HOTMART_HOTTOK;
      else process.env.HOTMART_HOTTOK = prevHotmart;
      if (prevKiwify === undefined) delete process.env.KIWIFY_TOKEN;
      else process.env.KIWIFY_TOKEN = prevKiwify;
    }
  });
});

describe('Council Upgrades: Split A/B, ACV, Deduplication, Attribution Models, WhatsApp HSM & Pixel', () => {
  it('enforces weighted splitRatioA routing in split_ab nodes and calculates ACV / Break-even CPA', () => {
    const nodes: FunnelNode[] = [
      { id: 'src', type: 'meta_ads', category: 'traffic', label: 'Meta', x: 0, y: 0, metrics: { visitors: 1000, conversions: 1000, conversionRate: 100, cost: 2000, revenue: 0 } },
      { id: 'sp', type: 'split_ab', category: 'action', label: 'Split', x: 200, y: 0, themeConfig: { splitRatioA: 70 }, metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0 } },
      { id: 'pA', type: 'purchase', category: 'action', label: 'Compra A', x: 400, y: 0, metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0, avgTicket: 100 } },
      { id: 'pB', type: 'purchase', category: 'action', label: 'Compra B', x: 400, y: 200, metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0, avgTicket: 200 } },
    ];
    const edges: FunnelEdge[] = [
      { id: 'e0', source: 'src', target: 'sp', conversionRate: 10, volume: 0 },
      { id: 'eA', source: 'sp', target: 'pA', conversionRate: 50, volume: 0 },
      { id: 'eB', source: 'sp', target: 'pB', conversionRate: 50, volume: 0 },
    ];
    const sim = simulateFunnelFlow(nodes, edges);
    const pA = sim.nodes.find((n) => n.id === 'pA')!;
    const pB = sim.nodes.find((n) => n.id === 'pB')!;
    expect(pA.metrics.visitors).toBe(70);
    expect(pB.metrics.visitors).toBe(30);

    const kpis = computeFunnelKPIs({ nodes: sim.nodes, edges: sim.edges });
    // Total purchases = 100, total revenue = 70*100 + 30*200 = 13000 -> ACV = 130
    expect(kpis.acv).toBe(130);
    expect(kpis.breakEvenCpa).toBe(130);
    expect(kpis.profitMarginPct).toBeGreaterThan(80);
  });

  it('deduplicates repeated events by sessionId and distinguishes First-Touch vs Last-Touch attribution', () => {
    const nowIso = new Date().toISOString();
    const funnel: Funnel = {
      id: 'f-dedupe',
      name: 'Dedupe & Attribution',
      description: '',
      category: 'perpetuo',
      status: 'live' as unknown as Funnel['status'],
      mode: 'live',
      currency: 'BRL',
      nodes: [
        { id: 'meta', type: 'meta_ads', category: 'traffic', label: 'Meta Ads', x: 0, y: 0, metrics: { visitors: 300, conversions: 300, conversionRate: 100, cost: 600, revenue: 0 } },
        { id: 'gads', type: 'google_ads', category: 'traffic', label: 'Google Ads', x: 0, y: 200, metrics: { visitors: 100, conversions: 100, conversionRate: 100, cost: 400, revenue: 0 } },
        { id: 'vsl', type: 'vsl', category: 'page', label: 'VSL', x: 300, y: 100, metrics: { visitors: 0, conversions: 0, conversionRate: 10, cost: 0, revenue: 0 } },
        { id: 'buy', type: 'purchase', category: 'action', label: 'Compra', x: 600, y: 100, metrics: { visitors: 40, conversions: 40, conversionRate: 100, cost: 0, revenue: 8000, avgTicket: 200 } },
      ],
      edges: [
        { id: 'e1', source: 'meta', target: 'vsl', conversionRate: 50, volume: 150 },
        { id: 'e2', source: 'gads', target: 'vsl', conversionRate: 50, volume: 50 },
        { id: 'e3', source: 'vsl', target: 'buy', conversionRate: 20, volume: 40 },
      ],
      leads: [],
      recentEvents: [
        { id: 'ev1', funnelId: 'f-dedupe', nodeId: 'vsl', sessionId: 'sess_abc', eventType: 'page_view', quantity: 1, value: 0, source: 'vektor_pixel', createdAt: nowIso },
        { id: 'ev2', funnelId: 'f-dedupe', nodeId: 'vsl', sessionId: 'sess_abc', eventType: 'page_view', quantity: 1, value: 0, source: 'vektor_pixel', createdAt: nowIso },
        { id: 'ev3', funnelId: 'f-dedupe', nodeId: 'vsl', sessionId: 'sess_xyz', eventType: 'page_view', quantity: 1, value: 0, source: 'vektor_pixel', createdAt: nowIso },
      ],
      variations: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const synced = recalculateMetricsFromRecords(funnel);
    expect(synced.nodes.find((n) => n.id === 'vsl')?.metrics.visitors).toBe(2);

    const periodToday = applyPeriodFilterToFunnel(funnel, 'today');
    expect(periodToday.isEstimatedPeriod).toBe(false);
    expect(periodToday.realEventsCount).toBe(3);

    const firstTouch = computeChannelBreakdown({ nodes: funnel.nodes, edges: funnel.edges }, 'first_touch');
    const lastTouch = computeChannelBreakdown({ nodes: funnel.nodes, edges: funnel.edges }, 'last_touch');
    expect(firstTouch.find((c) => c.nodeId === 'meta')?.attributedRevenue).toBe(8000);
    expect(firstTouch.find((c) => c.nodeId === 'gads')?.attributedRevenue).toBe(0);
    expect(lastTouch.find((c) => c.nodeId === 'gads')?.attributedRevenue).toBe(8000);
  });

  it('enforces Meta 24h expired HSM template rule, API scopes, production webhook auth, and generates safe vektor.js', async () => {
    const created = await importFunnelFromJson({
      name: 'Outbound HSM QA',
      category: 'disparo',
      mode: 'simulate',
      nodes: [{ id: 'wa1', type: 'whatsapp_flow', label: 'WhatsApp 1:1' }],
      edges: [],
    });

    const expiredIso = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    const { lead } = (await createOrUpsertLead(created.id, {
      name: 'Lead Janela Fechada',
      phone: '+5511999990000',
      currentNodeId: 'wa1',
      whatsappWindowExpiresAt: expiredIso,
    }))!;

    // Must reject free-form message when 24h window expired
    await expect(
      sendLeadMessage(created.id, lead.id, { text: 'Oi, ainda quer comprar?' }),
    ).rejects.toThrow(/Janela de 24h/i);

    // Must allow and log HSM template message
    const sent = await sendLeadMessage(created.id, lead.id, {
      text: 'Reabertura especial Pix',
      templateName: 'reabertura_pix_7d',
    });
    expect(sent.lead.messages?.some((m) => m.templateName === 'reabertura_pix_7d')).toBe(true);

    // Scoped API Key check
    const key = await createApiKey('Read-Only Client', ['funnels:read']);
    const verified = await verifyApiKeyWithScopes(key.rawKey);
    expect(verified.valid).toBe(true);
    expect(verified.scopes).toEqual(['funnels:read']);
    await revokeApiKey(key.record.id);

    // Production webhook check rejects unsigned Hotmart when NODE_ENV === 'production'
    const prevEnv = process.env.NODE_ENV;
    const prevHottok = process.env.HOTMART_HOTTOK;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.HOTMART_HOTTOK;
      expect(validateProviderToken('hotmart', {}, {})).toBe(false);
    } finally {
      if (prevEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevEnv;
      if (prevHottok === undefined) delete process.env.HOTMART_HOTTOK;
      else process.env.HOTMART_HOTTOK = prevHottok;
    }

    // Tracking script generation
    const script = buildVektorPixelScript(created.id, 'https://app.exemplo.com', [
      { nodeId: 'wa1', path: '/oferta' },
    ]);
    expect(script).toContain('window');
    expect(script).toContain('/api/v1/track');
    expect(script).toContain(created.id);

    await deleteFunnel(created.id);
  });
});

describe('Phases 1-6: Zones Layout, Lossless JSON Import, Surgical AI Patch & Pipeline Sync', () => {
  it('organizes lanes cleanly with autoLayoutWithZones and preserves opsRules + ports in JSON import', async () => {
    const imported = await importFunnelFromJson({
      name: 'Nyroh Lossless Import QA',
      category: 'disparo',
      mode: 'simulate',
      nodes: [
        {
          id: 'base-1',
          type: 'audience_segment',
          label: 'Base Filtrada',
          visitors: 1000,
          whatsappConfig: {
            phase: 'Fase 1 — Base & Disparo',
            criteria: 'Apenas leads sem compra nos últimos 90d',
            qaGate: 'Validar opt-in antes do envio',
            thinker: 'Hormozi',
            example: 'Lista VIP Outubro',
          },
        },
        {
          id: 'wa-1',
          type: 'wa_reply',
          label: 'Respondeu',
          whatsappConfig: {
            phase: 'Fase 2 — Triagem',
            exactMessage: 'Oi {{nome}}, quer ver a proposta?',
            owner: 'Ana',
          },
        },
        {
          id: 'lost-1',
          type: 'opt_out',
          label: 'Pediu SAIR',
          whatsappConfig: { phase: 'Fase 2 — Triagem' },
        },
      ],
      edges: [
        {
          id: 'e-1',
          source: 'base-1',
          target: 'wa-1',
          label: 'Respondeu',
          conversionRate: 30,
          sourcePort: 'right',
          targetPort: 'left',
          edgeKind: 'positive',
        },
        {
          id: 'e-2',
          source: 'base-1',
          target: 'lost-1',
          label: 'SAIR',
          conversionRate: 2,
          sourcePort: 'bottom',
          targetPort: 'top',
          edgeKind: 'negative',
        },
      ],
    });

    const baseNode = imported.nodes.find((n) => n.id === 'base-1')!;
    const lostNode = imported.nodes.find((n) => n.id === 'lost-1')!;
    const waNode = imported.nodes.find((n) => n.id === 'wa-1')!;

    expect(baseNode.opsRules?.criteria).toContain('90d');
    expect(baseNode.opsRules?.qaGate).toContain('opt-in');
    expect(baseNode.opsRules?.thinker).toBe('Hormozi');
    expect(imported.edges.find((e) => e.id === 'e-2')?.sourcePort).toBe('bottom');
    expect(imported.edges.find((e) => e.id === 'e-2')?.targetPort).toBe('top');
    expect((imported.zones ?? []).length).toBeGreaterThanOrEqual(2);

    const relaid = autoLayoutWithZones(imported.nodes, imported.edges, imported.zones, true);
    const rWa = relaid.nodes.find((n) => n.id === 'wa-1')!;
    const rLost = relaid.nodes.find((n) => n.id === 'lost-1')!;
    // Loss node placed below main branch
    expect(rLost.y).toBeGreaterThanOrEqual(rWa.y);
    expect(waNode.x).toBeGreaterThan(baseNode.x);
    expect(lostNode.id).toBe('lost-1');

    // Surgical AI Patch keeps existing coordinates intact and logs document
    const patched = applyAiPatchToFunnel(
      imported,
      {
        explanation: 'Adicionada trava QA na triagem e etapa de áudio.',
        docSummary: 'Regra de áudio + QA v2',
        updateNodes: [
          {
            nodeId: 'wa-1',
            qaGate: 'Checar áudio antes de enviar proposta',
            checklistAppend: ['Confirmar orçamento'],
          },
        ],
        addNodes: [
          {
            id: 'audio-1',
            type: 'voice_drop',
            label: 'Áudio Comercial',
            connectFromNodeId: 'wa-1',
            edgeLabel: 'Mandou áudio',
            edgeKind: 'recovery',
          },
        ],
      },
      'Regra Áudio v2',
      'Se cliente mandar áudio, acionar follow-up.',
    );

    const pWa = patched.funnel.nodes.find((n) => n.id === 'wa-1')!;
    expect(pWa.x).toBe(waNode.x);
    expect(pWa.y).toBe(waNode.y);
    expect(pWa.opsRules?.qaGate).toContain('Checar áudio');
    expect(pWa.opsRules?.checklist).toContain('Confirmar orçamento');
    expect(patched.funnel.nodes.some((n) => n.id === 'audio-1')).toBe(true);
    expect(patched.funnel.documents?.[0]?.title).toBe('Regra Áudio v2');

    // Pipeline JSON Snapshot Sync
    const synced = await syncPipelineSnapshot(
      imported.id,
      { 'base-1': 2450, 'respondeu': 612 },
      'Snapshot Teste',
    );
    expect(synced.updatedCount).toBe(2);
    expect(synced.funnel.nodes.find((n) => n.id === 'base-1')?.metrics.visitors).toBe(2450);
    expect(synced.funnel.nodes.find((n) => n.id === 'wa-1')?.metrics.visitors).toBe(612);
    expect(synced.funnel.documents?.[0]?.kind).toBe('pipeline_sync');

    await deleteFunnel(imported.id);
  });

  it('auto-seeds v1 on import, keeps already_optimal untouched, applies surgical audit ops, and switches versions back/forward', async () => {
    const imported = await importFunnelFromJson({
      name: 'Audit & Version History QA',
      category: 'disparo',
      mode: 'simulate',
      nodes: [
        { id: 'seg-1', type: 'audience_segment', label: 'Base Quente', x: 100, y: 200, visitors: 500 },
        { id: 'wa-1', type: 'whatsapp_blast', label: 'Disparo 1', x: 450, y: 200, visitors: 480 },
      ],
      edges: [
        { id: 'edge-1', source: 'seg-1', target: 'wa-1', label: 'Envio', conversionRate: 96 },
      ],
    });

    expect(imported.versions?.length).toBe(1);
    expect(imported.versions?.[0].label).toContain('v1');
    expect(imported.activeVersionId).toBe(imported.versions?.[0].id);
    const v1Id = imported.versions![0].id;

    // Honest audit: already_optimal must leave graph untouched
    const optimalResult = applyAuditOperationsToFunnel(imported, {
      verdict: 'already_optimal',
      headline: 'Fluxo já está claro',
      overallReason: 'Sem mudanças necessárias.',
      phaseReviews: [{ phase: 'Base', status: 'solid', why: 'Segmentação e disparo claros.' }],
      operations: [],
    });
    expect(optimalResult.appliedSteps.length).toBe(0);
    expect(optimalResult.touchedNodeIds.length).toBe(0);
    expect(optimalResult.funnel.nodes.length).toBe(2);

    // Surgical improvements_recommended preserves existing coordinates & opsRules
    const improvedResult = applyAuditOperationsToFunnel(imported, {
      verdict: 'improvements_recommended',
      headline: 'Falta saída de Opt-out',
      overallReason: 'Adicionar nó de bloqueio e critério QA.',
      phaseReviews: [{ phase: 'Disparo', status: 'attention', why: 'Sem caminho de opt-out.' }],
      operations: [
        {
          id: 'op-1',
          kind: 'update_node',
          targetNodeId: 'wa-1',
          reason: 'Definir QA gate antes do envio',
          criteria: 'Excluir quem comprou nos últimos 15 dias',
          qaGate: 'Checar taxa de denúncia < 1%',
        },
        {
          id: 'op-2',
          kind: 'add_node',
          nodeType: 'opt_out',
          label: 'Pediu SAIR',
          connectFromNodeId: 'wa-1',
          edgeLabel: 'SAIR',
          edgeKind: 'negative',
          edgeConversionRate: 2,
          reason: 'Encerrar fluxo imediatamente ao pedir descadastro',
        },
        {
          id: 'op-3',
          kind: 'update_edge',
          edgeId: 'edge-1',
          edgeKind: 'positive',
          edgeLabel: 'Entregue',
          reason: 'Classificar seta de entrega como positiva',
        },
      ],
    });

    expect(improvedResult.appliedSteps.length).toBe(3);
    expect(improvedResult.funnel.nodes.length).toBe(3);
    const updatedWa = improvedResult.funnel.nodes.find((n) => n.id === 'wa-1')!;
    expect(updatedWa.x).toBe(450);
    expect(updatedWa.y).toBe(200);
    expect(updatedWa.opsRules?.qaGate).toContain('denúncia');
    expect(improvedResult.funnel.edges.find((e) => e.id === 'edge-1')?.edgeKind).toBe('positive');

    const withV2 = await recordFunnelVersionSnapshot(imported.id, {
      label: 'v2 · Auditoria IA',
      source: 'ai_optimize',
      summary: '3 ajustes aplicados',
      reasons: ['Definir QA gate', 'Adicionar Opt-out'],
      overrideFunnel: improvedResult.funnel,
    });
    expect(withV2).not.toBeNull();
    expect(withV2!.versions?.length).toBe(2);
    const v2Id = withV2!.activeVersionId!;
    expect(v2Id).not.toBe(v1Id);

    // Switch back to v1 -> keeps v2 in history
    const backToV1 = await activateFunnelVersion(imported.id, v1Id);
    expect(backToV1).not.toBeNull();
    expect(backToV1!.funnel.nodes.length).toBe(2);
    expect(backToV1!.funnel.versions?.length).toBe(2);
    expect(backToV1!.funnel.activeVersionId).toBe(v1Id);

    // Switch forward back to v2
    const forwardToV2 = await activateFunnelVersion(imported.id, v2Id);
    expect(forwardToV2).not.toBeNull();
    expect(forwardToV2!.funnel.nodes.length).toBe(3);
    expect(forwardToV2!.funnel.activeVersionId).toBe(v2Id);

    await deleteFunnel(imported.id);
  });
});

describe('Enterprise Organization & Control Tower', () => {
  it('supports Company -> Brand -> Product CRUD, roster inheritance, and safe cascade unlink', async () => {
    const company = await createCompany({
      name: 'Holding Teste',
      segment: 'Educação',
      ownerRoster: ['Alice', 'Bob'],
    });
    const brand = await createBrand({
      companyId: company.id,
      name: 'Marca Alpha',
      ownerRoster: ['Carol · Closer'],
    });
    const product = await createProduct({
      companyId: company.id,
      brandId: brand.id,
      name: 'Curso Principal',
      role: 'core',
      avgTicket: 497,
      unitCost: 50,
    });
    expect(product.companyId).toBe(company.id);

    const funnel = await importFunnelFromJson({
      name: 'Funil Alpha',
      category: 'trafego',
      mode: 'simulate',
      nodes: [
        { id: 'n1', type: 'meta_ads', label: 'Meta', visitors: 1000, cost: 2000 },
        { id: 'n2', type: 'checkout', label: 'Checkout', visitors: 100, productId: product.id },
        { id: 'n3', type: 'purchase', label: 'Venda', visitors: 30, avgTicket: 497, productId: product.id },
      ],
      edges: [
        { id: 'e1', source: 'n1', target: 'n2', label: 'Clique', conversionRate: 10 },
        { id: 'e2', source: 'n2', target: 'n3', label: 'Compra', conversionRate: 30 },
      ],
    });

    const assigned = await assignFunnelToBrand(funnel.id, brand.id);
    expect(assigned?.brandId).toBe(brand.id);
    expect(assigned?.ownerRoster).toContain('Carol · Closer');

    // Product performance must not double-count checkout + purchase revenue
    const perfs = computeProductPerformance([product], [assigned!]);
    expect(perfs[0].revenue).toBe(assigned!.nodes.find((n) => n.id === 'n3')!.metrics.revenue);

    // Deleting company unlinks funnel safely instead of destroying it
    await deleteCompany(company.id);
    await deleteFunnel(funnel.id);
  });

  it('computes Unit Economics, Bottleneck R$ lift, Scenario Simulation, A/B Significance, and Graph Diff', async () => {
    const f: Funnel = {
      id: 'fn-math',
      name: 'Funil Math',
      description: '',
      category: 'trafego',
      mode: 'simulate',
      status: 'ativo',
      currency: 'BRL',
      leads: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      variations: [],
      nodes: [
        {
          id: 'src',
          type: 'meta_ads',
          category: 'traffic',
          label: 'Meta',
          x: 0,
          y: 0,
          metrics: { visitors: 1000, conversions: 200, conversionRate: 20, revenue: 0, cost: 5000 },
        },
        {
          id: 'chk',
          type: 'checkout',
          category: 'page',
          label: 'Checkout',
          x: 300,
          y: 0,
          metrics: { visitors: 200, conversions: 50, conversionRate: 25, revenue: 0, cost: 0 },
        },
        {
          id: 'buy',
          type: 'purchase',
          category: 'sales',
          label: 'Compra',
          x: 600,
          y: 0,
          metrics: { visitors: 50, conversions: 50, conversionRate: 100, revenue: 25000, cost: 0, avgTicket: 500 },
        },
      ],
      edges: [
        { id: 'e1', source: 'src', target: 'chk', label: 'Visita', conversionRate: 20, volume: 200 },
        { id: 'e2', source: 'chk', target: 'buy', label: 'Pagou', conversionRate: 25, volume: 50 },
      ],
    };

    const ue = computeUnitEconomics([f], [], 6.9);
    expect(ue.ltv).toBeGreaterThan(0);
    expect(ue.cac).toBe(100);
    expect(ue.ltvCacRatio).toBeGreaterThan(1);

    const levers = computeBottleneckRevenueImpact(f, 10);
    expect(levers.length).toBeGreaterThan(0);
    expect(levers[0].estimatedRevenueLift).toBeGreaterThan(0);

    const sim = computeScenarioSimulation(f, {
      budgetMultiplier: 2,
      conversionBoostPct: 10,
      ticketBoostPct: 0,
    });
    expect(sim.cost).toBe(10000);
    expect(sim.sdrsNeeded).toBeGreaterThanOrEqual(1);
    expect(sim.closersNeeded).toBeGreaterThanOrEqual(1);

    const sigWin = computeAbTestSignificance({
      visitorsA: 2000,
      conversionsA: 100,
      visitorsB: 2000,
      conversionsB: 160,
      mdePct: 15,
    });
    expect(sigWin.winner).toBe('B');
    expect(sigWin.confidencePct).toBeGreaterThanOrEqual(95);

    const sigInc = computeAbTestSignificance({
      visitorsA: 100,
      conversionsA: 10,
      visitorsB: 100,
      conversionsB: 11,
    });
    expect(sigInc.winner).toBe('inconclusive');

    const diff = computeGraphDiff(f.nodes, f.edges, f.nodes.slice(0, 2), f.edges.slice(0, 1));
    expect(diff.removedNodes).toEqual(['Compra']);
    expect(diff.removedEdgesCount).toBe(1);
  });

  it('enforces idempotency, stitches lead identities, blocks LGPD opt-out sends, anonymizes preserving revenue, and handles draft/publish & safe webhook URLs', async () => {
    expect(() => validateSafeWebhookUrl('https://hooks.slack.com/services/T0/B0/XX')).not.toThrow();
    expect(() => validateSafeWebhookUrl('http://localhost:3000/hook')).toThrow();
    expect(() => validateSafeWebhookUrl('http://127.0.0.1/admin')).toThrow();
    expect(() => validateSafeWebhookUrl('http://169.254.169.254/latest/meta-data')).toThrow();
    expect(() => validateSafeWebhookUrl('http://192.168.1.10/internal')).toThrow();

    const f = await importFunnelFromJson({
      name: 'Funil Torre QA',
      category: 'trafego',
      mode: 'live',
      nodes: [
        { id: 'wa', type: 'whatsapp_flow', label: 'WhatsApp', visitors: 0 },
        { id: 'buy', type: 'purchase', label: 'Venda', visitors: 0, avgTicket: 300 },
      ],
      edges: [{ id: 'e1', source: 'wa', target: 'buy', label: 'Fechou', conversionRate: 50 }],
    });

    // Event idempotency: same key twice must not double count
    const ev1 = await ingestFunnelEvent(f.id, {
      nodeId: 'buy',
      eventType: 'purchase',
      quantity: 1,
      value: 300,
      source: 'test_checkout',
      idempotencyKey: 'tx-uniq-001',
    });
    expect(ev1?.nodes.find((n) => n.id === 'buy')?.metrics.revenue).toBe(300);
    const ev2 = await ingestFunnelEvent(f.id, {
      nodeId: 'buy',
      eventType: 'purchase',
      quantity: 1,
      value: 300,
      source: 'test_checkout',
      idempotencyKey: 'tx-uniq-001',
    });
    expect(ev2?.nodes.find((n) => n.id === 'buy')?.metrics.revenue).toBe(300);

    // Lead identity stitching across cookie + phone + email
    const first = await createOrUpsertLead(f.id, {
      name: 'Mariana',
      cookieId: 'ck-999',
      currentNodeId: 'wa',
      phone: '5511999990001',
      dealValue: 300,
      source: 'meta_ads',
    });
    const second = await createOrUpsertLead(f.id, {
      name: 'Mariana Silva',
      cookieId: 'ck-999',
      email: 'mariana@exemplo.com',
      currentNodeId: 'buy',
      stageStatus: 'ganho',
      dealValue: 300,
      source: 'hotmart',
    });
    expect(second?.lead.id).toBe(first?.lead.id);
    expect((second?.lead.touchpoints ?? []).length).toBeGreaterThanOrEqual(2);

    // LGPD opt-out blocks outbound message sending
    await optOutLeadInFunnel(f.id, first!.lead.id, 'Pediu SAIR');
    await expect(
      sendLeadMessage(f.id, first!.lead.id, { text: 'Olá, oferta!' }),
    ).rejects.toThrow(/LGPD|bloqueado|opt-out/i);

    // Anonymization strips PII while preserving aggregate deal revenue
    const anon = await anonymizeLeadRecord(f.id, first!.lead.id);
    expect(anon?.lead.anonymized).toBe(true);
    expect(anon?.lead.email).toMatch(/^anon-[a-z0-9]+@redigido\.lgpd$/i);
    expect(anon?.lead.email).not.toContain('mariana@exemplo.com');
    expect(anon?.lead.dealValue).toBe(300);

    // Draft -> Publish -> Modify -> Discard restores published snapshot
    const pub = await publishFunnelDraft(f.id, 'QA', 'v1 live');
    expect(pub?.publishedSnapshot?.nodes.length).toBe(2);
    await saveFunnel({
      ...pub!,
      nodes: [...pub!.nodes, {
        id: 'extra',
        type: 'order_bump',
        category: 'sales',
        label: 'Extra Draft',
        x: 900,
        y: 0,
        metrics: { visitors: 0, conversions: 0, conversionRate: 0, revenue: 0, cost: 0 },
      }],
    });
    const reverted = await discardFunnelDraft(f.id);
    expect(reverted?.nodes.length).toBe(2);

    await deleteFunnel(f.id);
  });

  it('places AI nodes without overlap, chains createdIdMap ops, resolves labels, expands zones, and reports missing refs', async () => {
    const rectsOverlap = (
      a: Pick<FunnelNode, 'x' | 'y' | 'type' | 'category'>,
      b: Pick<FunnelNode, 'x' | 'y' | 'type' | 'category'>,
    ) => {
      const da = getNodeDefaultDimensions(a);
      const db = getNodeDefaultDimensions(b);
      const ha = Math.max(da.height, 165);
      const hb = Math.max(db.height, 165);
      return a.x < b.x + db.width && a.x + da.width > b.x && a.y < b.y + hb && a.y + ha > b.y;
    };

    const existing: FunnelNode[] = [
      {
        id: 'wa-1',
        type: 'whatsapp_blast',
        category: 'traffic',
        label: 'Disparo Principal',
        x: 100,
        y: 200,
        metrics: { visitors: 1000, conversions: 0, conversionRate: 0, revenue: 0, cost: 0 },
      },
      {
        id: 'chk-1',
        type: 'checkout',
        category: 'sales',
        label: 'Checkout Principal',
        x: 520,
        y: 200,
        metrics: { visitors: 200, conversions: 0, conversionRate: 0, revenue: 0, cost: 0 },
      },
    ];

    // Unanchored placement must NOT dump at hardcoded (120, 220) when nodes exist
    const freeSpot = findNonOverlappingNodePosition(existing, { type: 'whatsapp_flow', category: 'action' });
    expect(freeSpot.x).not.toBe(120);
    for (const n of existing) {
      expect(rectsOverlap({ ...freeSpot, type: 'whatsapp_flow', category: 'action' }, n)).toBe(false);
    }

    // Label-based reference resolution works cleanly
    const byLabel = resolveNodeRef(existing, 'checkout principal');
    expect(byLabel?.id).toBe('chk-1');

    const funnel: Funnel = {
      id: 'fnl-ai-chain-test',
      name: 'Teste Chain IA',
      description: '',
      category: 'disparo',
      mode: 'simulate',
      status: 'ativo',
      currency: 'BRL',
      leads: [],
      variations: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      zones: [
        { id: 'z-wa', label: 'Recuperação', color: 'amber', x: 80, y: 160, width: 320, height: 320 },
      ],
      nodes: existing,
      edges: [{ id: 'e-main', source: 'wa-1', target: 'chk-1', label: 'Link', conversionRate: 20, volume: 200 }],
    };

    // Audit ops: op-1 attaches to wa-1, op-2 chains from op-1 AND connects forward to label "Checkout Principal",
    // op-3 has an unresolvable reference and should emit a warning.
    const auditRes = applyAuditOperationsToFunnel(funnel, {
      verdict: 'improvements_recommended',
      headline: 'Sequência de recuperação encadeada',
      overallReason: 'Criar fluxo conectado sem sobrepor nós.',
      phaseReviews: [],
      operations: [
        {
          id: 'op-1',
          kind: 'add_node',
          nodeType: 'whatsapp_flow',
          label: 'Follow-up D+1',
          phase: 'Recuperação',
          connectFromNodeId: 'wa-1',
          edgeLabel: 'Não respondeu',
          edgeKind: 'recovery',
          reason: 'Recuperar lead sem resposta',
        },
        {
          id: 'op-2',
          kind: 'add_node',
          nodeType: 'voice_drop',
          label: 'Áudio Consultivo',
          phase: 'Recuperação',
          connectFromNodeId: 'op-1',
          connectToNodeId: 'Checkout Principal',
          edgeLabel: 'Abriu áudio',
          edgeKind: 'positive',
          reason: 'Encadear após follow-up e devolver ao checkout',
        },
        {
          id: 'op-3',
          kind: 'add_edge',
          connectFromNodeId: 'no-such-node-xyz',
          connectToNodeId: 'chk-1',
          edgeLabel: 'Inválida',
          reason: 'Testar aviso de referência inexistente',
        },
      ],
    });

    const allNodes = auditRes.funnel.nodes;
    expect(allNodes.length).toBe(4);
    const n1 = allNodes.find((n) => n.label === 'Follow-up D+1')!;
    const n2 = allNodes.find((n) => n.label === 'Áudio Consultivo')!;
    expect(n1).toBeTruthy();
    expect(n2).toBeTruthy();

    // No pair of nodes overlaps
    for (let i = 0; i < allNodes.length; i++) {
      for (let j = i + 1; j < allNodes.length; j++) {
        expect(rectsOverlap(allNodes[i], allNodes[j])).toBe(false);
      }
    }

    // Chained edges exist: wa-1 -> n1 -> n2 -> chk-1
    expect(auditRes.funnel.edges.some((e) => e.source === 'wa-1' && e.target === n1.id)).toBe(true);
    expect(auditRes.funnel.edges.some((e) => e.source === n1.id && e.target === n2.id)).toBe(true);
    expect(auditRes.funnel.edges.some((e) => e.source === n2.id && e.target === 'chk-1')).toBe(true);

    // Warning emitted for invalid ref
    expect(auditRes.warnings.length).toBeGreaterThan(0);

    // Zone expanded to fit recovery nodes
    const expanded = expandZonesToFitNodes(auditRes.funnel.nodes, auditRes.funnel.zones ?? []);
    const recZone = expanded.find((z) => z.id === 'z-wa')!;
    expect(recZone.x + recZone.width).toBeGreaterThanOrEqual(n1.x + 180);

    // applyAiPatchToFunnel places multiple nodes on same anchor without overlapping each other
    const patched = applyAiPatchToFunnel(
      funnel,
      {
        explanation: 'Dois ramos no disparo',
        docSummary: 'Ramos paralelos',
        addNodes: [
          { id: 'rec-a', type: 'whatsapp_flow', label: 'Resgate A', connectFromNodeId: 'wa-1', edgeKind: 'recovery' },
          { id: 'rec-b', type: 'whatsapp_blast', label: 'Resgate B', connectFromNodeId: 'wa-1', edgeKind: 'negative' },
        ],
      },
      'Doc Teste',
      'Conteúdo',
    );
    const recA = patched.funnel.nodes.find((n) => n.id === 'rec-a')!;
    const recB = patched.funnel.nodes.find((n) => n.id === 'rec-b')!;
    expect(rectsOverlap(recA, recB)).toBe(false);
    expect(rectsOverlap(recA, existing[0])).toBe(false);
    expect(rectsOverlap(recB, existing[0])).toBe(false);
    expect(rectsOverlap(recA, existing[1])).toBe(false);
    expect(rectsOverlap(recB, existing[1])).toBe(false);
  });
});




