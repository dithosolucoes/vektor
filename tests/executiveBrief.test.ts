import { describe, expect, it } from 'vitest';
import {
  computeExecutiveOverview,
  computeNodeConfidenceCounts,
  createEmptyExecutiveBrief,
  nodeMatchesConfidenceFilter,
} from '../src/shared/executiveBrief.ts';
import { sanitizeExecutiveBrief } from '../src/server/executiveBriefAi.ts';
import { buildPresentationBlueprint } from '../src/shared/presentationReport.ts';
import type { Funnel, FunnelNode } from '../src/shared/types.ts';

function makeNode(overrides: Partial<FunnelNode>): FunnelNode {
  return {
    id: overrides.id ?? 'n1',
    type: overrides.type ?? 'optin',
    category: overrides.category ?? 'page',
    label: overrides.label ?? 'Etapa 1',
    x: 0,
    y: 0,
    ...overrides,
    metrics: {
      visitors: 0,
      conversions: 0,
      conversionRate: 0,
      cost: 0,
      revenue: 0,
      ...(overrides.metrics ?? {}),
    },
  };
}

function makeFunnel(overrides: Partial<Funnel> = {}): Funnel {
  return {
    id: overrides.id ?? 'f1',
    name: overrides.name ?? 'Funil Diagnóstico',
    description: overrides.description ?? 'Teste',
    category: overrides.category ?? 'perpetuo',
    mode: overrides.mode ?? 'simulate',
    status: overrides.status ?? 'ativo',
    nodes: overrides.nodes ?? [],
    edges: overrides.edges ?? [],
    leads: overrides.leads ?? [],
    variations: overrides.variations ?? [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    ...overrides,
    currency: overrides.currency ?? 'BRL',
  };
}

describe('executiveBrief helpers', () => {
  it('flags hasRealData as false when visitors, revenue, and cost are zero', () => {
    const funnel = makeFunnel({
      nodes: [
        makeNode({ id: 'a', label: 'Entrada', confidence: 'fact', confidenceNote: 'Print do site' }),
        makeNode({ id: 'b', label: 'Checkout', confidence: 'pending', confidenceNote: 'Confirmar taxa' }),
      ],
    });
    const overview = computeExecutiveOverview({ rootFunnel: funnel });
    expect(overview.hasRealData).toBe(false);
    expect(overview.confidence).toEqual({
      fact: 1,
      estimate: 0,
      hypothesis: 0,
      pending: 1,
      unset: 0,
      total: 2,
    });
    expect(overview.pendingEvidence).toHaveLength(1);
    expect(overview.pendingEvidence[0]).toMatchObject({
      nodeId: 'b',
      reason: 'pending_status',
      note: 'Confirmar taxa',
    });
  });

  it('computes totals, visual proofs, and review counts across scope funnels', () => {
    const root = makeFunnel({
      id: 'root',
      name: 'Principal',
      nodes: [
        makeNode({
          id: 'n-in',
          category: 'traffic',
          type: 'meta_ads',
          label: 'Anúncio',
          confidence: 'estimate',
          metrics: { visitors: 1000, conversions: 200, conversionRate: 20, cost: 500, revenue: 0 },
        }),
        makeNode({
          id: 'n-buy',
          category: 'sales',
          type: 'purchase',
          label: 'Compra',
          confidence: 'fact',
          metrics: { visitors: 50, conversions: 50, conversionRate: 100, cost: 0, revenue: 2500 },
        }),
      ],
      edges: [{ id: 'e1', source: 'n-in', target: 'n-buy', conversionRate: 5, volume: 50 }],
    });

    const child = makeFunnel({
      id: 'child',
      name: 'Subfunil',
      parentFunnelId: 'root',
      nodes: [
        makeNode({
          id: 'c1',
          label: 'Página Extra',
          confidence: 'hypothesis',
          metrics: { visitors: 100, conversions: 10, conversionRate: 10, cost: 100, revenue: 0 },
        }),
      ],
    });

    const overview = computeExecutiveOverview({
      rootFunnel: root,
      scopeFunnels: [root, child],
      assetsByFunnelId: {
        root: [
          {
            id: 'asset-1',
            funnelId: 'root',
            nodeId: 'n-in',
            kind: 'image',
            label: 'Criativo Principal',
            isCover: true,
            inlineSafe: true,
          },
        ],
      },
      reviews: [
        {
          id: 'r1',
          funnelId: 'root',
          nodeId: 'n-in',
          kind: 'changes_requested',
          authorName: 'CEO',
          message: 'Ajustar headline',
          createdAt: '2026-01-03T00:00:00.000Z',
          resolved: false,
        },
        {
          id: 'r2',
          funnelId: 'root',
          nodeId: 'n-buy',
          kind: 'approved',
          authorName: 'CEO',
          message: 'Ok',
          createdAt: '2026-01-03T00:00:00.000Z',
          resolved: true,
        },
      ],
    });

    expect(overview.hasRealData).toBe(true);
    expect(overview.totals.visitors).toBe(1100);
    expect(overview.totals.revenue).toBe(2500);
    expect(overview.totals.cost).toBe(600);
    expect(overview.totals.netProfit).toBe(1900);
    expect(overview.totals.roas).toBeCloseTo(2500 / 600, 3);
    expect(overview.visualProofs).toHaveLength(1);
    expect(overview.visualProofs[0]?.assetId).toBe('asset-1');
    expect(overview.unresolvedReviews).toHaveLength(1);
    expect(overview.approvedReviewsCount).toBe(1);
    expect(overview.subfunnelsCount).toBe(1);
  });

  it('filters nodes by confidence level accurately', () => {
    expect(nodeMatchesConfidenceFilter({ confidence: 'fact' }, 'all')).toBe(true);
    expect(nodeMatchesConfidenceFilter({ confidence: 'fact' }, 'fact')).toBe(true);
    expect(nodeMatchesConfidenceFilter({ confidence: 'estimate' }, 'fact')).toBe(false);
    expect(nodeMatchesConfidenceFilter({}, 'pending')).toBe(false);
    expect(computeNodeConfidenceCounts([makeNode({ id: 'x' })]).unset).toBe(1);
  });

  it('sanitizes executive brief payloads safely', () => {
    const empty = createEmptyExecutiveBrief();
    expect(empty.projectStatus).toBe('diagnostico');

    const sanitized = sanitizeExecutiveBrief({
      projectStatus: 'em_execucao',
      headline: '  Visão clara do projeto  ',
      findings: ['  Fato 1  ', '', 123],
      risks: ['Risco A'],
      missingInputs: ['Print de CAC'],
      priorities: [
        { id: 'p1', title: 'Validar oferta', owner: 'Time Produto', impact: 'Alto', done: true },
        { id: 'bad', title: '   ' },
      ],
    });

    expect(sanitized?.projectStatus).toBe('em_execucao');
    expect(sanitized?.headline).toBe('Visão clara do projeto');
    expect(sanitized?.findings).toEqual(['Fato 1']);
    expect(sanitized?.risks).toEqual(['Risco A']);
    expect(sanitized?.missingInputs).toEqual(['Print de CAC']);
    expect(sanitized?.priorities).toHaveLength(1);
    expect(sanitized?.priorities[0]).toMatchObject({
      id: 'p1',
      title: 'Validar oferta',
      owner: 'Time Produto',
      impact: 'Alto',
      done: true,
    });
  });

  it('includes executive brief and confidence metadata in presentation blueprint', () => {
    const funnel = makeFunnel({
      executiveBrief: {
        projectStatus: 'em_revisao',
        headline: 'Pronto para alinhamento',
        findings: ['Oferta validada'],
        risks: ['Sem tracking de conversão'],
        priorities: [{ id: 'p1', title: 'Instalar pixel', done: false }],
        missingInputs: ['Investimento mensal'],
        updatedAt: '2026-01-05T00:00:00.000Z',
      },
      nodes: [
        makeNode({
          id: 'n1',
          label: 'Landing',
          confidence: 'fact',
          confidenceNote: 'Captura validada',
        }),
      ],
    });

    const report = buildPresentationBlueprint({ funnel, products: [] });
    expect(report.hasRealData).toBe(false);
    expect(report.confidenceCounts?.fact).toBe(1);
    expect(report.executiveBrief?.headline).toBe('Pronto para alinhamento');
    expect(report.nodeDetails.n1?.confidence).toBe('fact');
    expect(report.nodeDetails.n1?.confidenceLabel).toBe('Fato');
    expect(report.nodeDetails.n1?.confidenceNote).toBe('Captura validada');
  });
});
