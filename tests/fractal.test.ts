import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildFunnelTree,
  buildLayeredJsonBundle,
  collectDescendantSubfunnels,
  computeChildFunnelRollup,
  computeFunnelDepth,
  computeInheritedContext,
  detectNodeRollupDivergence,
  previewIncrementalJson,
  wouldCreateCycle,
} from '../src/shared/fractalFunnel.ts';
import { buildPresentationBlueprint } from '../src/shared/presentationReport.ts';
import {
  createFunnel,
  createSubfunnelForEntity,
  deleteFunnel,
  feedIncrementalJson,
  getFunnel,
  importFunnelFromJson,
  linkExistingSubfunnel,
  listEnterpriseCatalog,
  listFunnels,
  resetStoreCacheForTests,
  saveFunnel,
  syncNodeRollupFromChild,
  unlinkSubfunnelFromEntity,
} from '../src/server/store.ts';

describe('Universal Fractal Sub-Funnels', () => {
  let preExistingFunnelIds = new Set<string>();

  beforeEach(async () => {
    resetStoreCacheForTests();
    const existing = await listFunnels();
    preExistingFunnelIds = new Set(existing.map((f) => f.id));
  });

  afterEach(async () => {
    const current = await listFunnels();
    for (const f of current) {
      if (!preExistingFunnelIds.has(f.id)) {
        await deleteFunnel(f.id);
      }
    }
    resetStoreCacheForTests();
  });

  it('supports unlimited-depth nesting across nodes and blocks cycles (anti-loop)', async () => {
    const root = await createFunnel({
      name: 'Funil Raiz Macro',
      nodes: [
        {
          id: 'n-vsl',
          type: 'vsl',
          category: 'page',
          label: 'Página VSL',
          x: 0,
          y: 0,
          metrics: { visitors: 1000, conversions: 150, conversionRate: 15, cost: 500, revenue: 4500 },
        },
      ],
      edges: [],
    });

    // Level 1 inside VSL node
    const l1 = await createSubfunnelForEntity({
      name: 'Funil da VSL',
      ownerEntityType: 'node',
      ownerEntityId: 'n-vsl',
      ownerEntityLabel: 'Página VSL',
      parentFunnelId: root.id,
    });
    const l1NodeId = l1.childFunnel.nodes[0].id;

    // Level 2 inside L1 first node
    const l2 = await createSubfunnelForEntity({
      name: 'Funil do Hook',
      ownerEntityType: 'node',
      ownerEntityId: l1NodeId,
      ownerEntityLabel: l1.childFunnel.nodes[0].label,
      parentFunnelId: l1.childFunnel.id,
    });
    const l2NodeId = l2.childFunnel.nodes[0].id;

    // Level 3 inside L2 first node
    const l3 = await createSubfunnelForEntity({
      name: 'Micro-teste Criativo',
      ownerEntityType: 'node',
      ownerEntityId: l2NodeId,
      ownerEntityLabel: l2.childFunnel.nodes[0].label,
      parentFunnelId: l2.childFunnel.id,
    });

    const all = await listFunnels();
    expect(computeFunnelDepth(all, root.id)).toBe(0);
    expect(computeFunnelDepth(all, l1.childFunnel.id)).toBe(1);
    expect(computeFunnelDepth(all, l2.childFunnel.id)).toBe(2);
    expect(computeFunnelDepth(all, l3.childFunnel.id)).toBe(3);

    // Anti-loop check: cannot attach root inside its great-grandchild l3
    expect(wouldCreateCycle(all, l3.childFunnel.id, root.id)).toBe(true);
    await expect(
      linkExistingSubfunnel({
        childFunnelId: root.id,
        ownerEntityType: 'node',
        ownerEntityId: l3.childFunnel.nodes[0].id,
        parentFunnelId: l3.childFunnel.id,
      }),
    ).rejects.toThrow(/loop infinito/i);

    const tree = buildFunnelTree(all);
    expect(tree.maxDepth).toBeGreaterThanOrEqual(3);
  });

  it('builds layered JSON (macro, parent, current, expanded) accurately', async () => {
    const root = await createFunnel({
      name: 'Macro Campanha',
      nodes: [
        {
          id: 'c1',
          type: 'landing',
          category: 'page',
          label: 'Entrada',
          x: 0,
          y: 0,
          metrics: { visitors: 500, conversions: 100, conversionRate: 20, cost: 0, revenue: 0 },
        },
      ],
      edges: [],
    });
    const child = await createSubfunnelForEntity({
      name: 'Sub Camada Interna',
      ownerEntityType: 'node',
      ownerEntityId: 'c1',
      ownerEntityLabel: 'Entrada',
      parentFunnelId: root.id,
    });

    const [all, catalog] = await Promise.all([listFunnels(), listEnterpriseCatalog()]);
    const bundle = buildLayeredJsonBundle(
      all,
      catalog.companies,
      catalog.brands,
      catalog.products,
      child.childFunnel.id,
    );

    expect(bundle.macro.mode).toBe('macro_references');
    expect(bundle.parent).not.toBeNull();
    expect((bundle.parent as { id: string }).id).toBe(root.id);
    expect((bundle.current as { id: string }).id).toBe(child.childFunnel.id);

    const rootBundle = buildLayeredJsonBundle(
      all,
      catalog.companies,
      catalog.brands,
      catalog.products,
      root.id,
    );
    const expandedNodes = (rootBundle.expanded as { nodes: Array<{ expandedChildFunnel?: { id: string } }> }).nodes;
    expect(expandedNodes[0].expandedChildFunnel?.id).toBe(child.childFunnel.id);
  });

  it('detects divergence, syncs roll-up KPIs, and safely unlinks without deleting child', async () => {
    const parent = await createFunnel({
      name: 'Pai Divergente',
      nodes: [
        {
          id: 'p-node',
          type: 'vsl',
          category: 'page',
          label: 'VSL Principal',
          x: 0,
          y: 0,
          metrics: { visitors: 5000, conversions: 50, conversionRate: 1, cost: 100, revenue: 200 },
        },
      ],
      edges: [],
    });

    const created = await createSubfunnelForEntity({
      name: 'Sub VSL Real',
      ownerEntityType: 'node',
      ownerEntityId: 'p-node',
      ownerEntityLabel: 'VSL Principal',
      parentFunnelId: parent.id,
      nodes: [
        {
          id: 's1',
          type: 'landing',
          category: 'page',
          label: 'Início',
          x: 0,
          y: 0,
          metrics: { visitors: 1000, conversions: 200, conversionRate: 20, cost: 0, revenue: 0 },
        },
        {
          id: 's2',
          type: 'purchase',
          category: 'action',
          label: 'Venda',
          x: 300,
          y: 0,
          metrics: { visitors: 200, conversions: 200, conversionRate: 100, cost: 0, revenue: 10000 },
        },
      ],
      edges: [],
    });

    const freshParent = await getFunnel(parent.id);
    const div = detectNodeRollupDivergence(freshParent!.nodes[0], created.childFunnel);
    expect(div.diverges).toBe(true);

    const synced = await syncNodeRollupFromChild(parent.id, 'p-node');
    const rollup = computeChildFunnelRollup(created.childFunnel);
    expect(synced.funnel.nodes[0].metrics.revenue).toBe(rollup.revenue);
    expect(synced.funnel.nodes[0].childFunnelSyncMode).toBe('rollup');

    const unlinked = await unlinkSubfunnelFromEntity({
      ownerEntityType: 'node',
      ownerEntityId: 'p-node',
      parentFunnelId: parent.id,
    });
    expect(unlinked.unlinked).toBe(true);
    // Child funnel still exists independently!
    const stillThere = await getFunnel(created.childFunnel.id);
    expect(stillThere).not.toBeNull();
  });

  it('previews and feeds incremental JSON (attach_child with nested layers + merge_current)', async () => {
    const base = await createFunnel({
      name: 'Funil Base Feed',
      nodes: [
        {
          id: 'base-1',
          type: 'meta_ads',
          category: 'traffic',
          label: 'Meta Ads Base',
          x: 0,
          y: 0,
          metrics: { visitors: 1000, conversions: 1000, conversionRate: 100, cost: 300, revenue: 0 },
        },
      ],
      edges: [],
    });

    const rawNested = {
      name: 'Camada Aninhada Feed',
      nodes: [
        {
          id: 'f1',
          type: 'vsl',
          label: 'VSL Alimentada',
          visitors: 1000,
          expandedChildFunnel: {
            name: 'Sub-subfunil Automático',
            nodes: [{ id: 'ff1', type: 'landing', label: 'Hook Interno', visitors: 1000 }],
            edges: [],
          },
        },
      ],
      edges: [],
    };

    const preview = previewIncrementalJson({
      allFunnels: await listFunnels(),
      mode: 'attach_child',
      targetFunnelId: base.id,
      targetLabel: base.name,
      rawText: JSON.stringify(rawNested),
    });
    expect(preview.valid).toBe(true);
    expect(preview.nestedSubfunnelsCount).toBe(1);

    const attached = await feedIncrementalJson({
      mode: 'attach_child',
      targetOwnerType: 'node',
      targetOwnerId: 'base-1',
      targetOwnerLabel: 'Meta Ads Base',
      targetFunnelId: base.id,
      payload: rawNested,
    });
    expect(attached.nestedCreatedCount).toBe(1);

    const merged = await feedIncrementalJson({
      mode: 'merge_current',
      targetFunnelId: base.id,
      payload: {
        nodes: [{ id: 'new-merged', type: 'checkout', label: 'Checkout Novo', visitors: 200 }],
        edges: [{ source: 'base-1', target: 'new-merged', conversionRate: 20 }],
      },
    });
    expect(merged.funnel.nodes.length).toBe(2);
    expect((merged.funnel.versions?.length ?? 0)).toBeGreaterThanOrEqual(1);
  });

  it('auto-propagates roll-up metrics up to parent in real time when child is saved in rollup mode', async () => {
    const parent = await createFunnel({
      name: 'Funil Pai Auto',
      nodes: [
        {
          id: 'auto-node',
          type: 'vsl',
          category: 'page',
          label: 'VSL Auto',
          x: 0,
          y: 0,
          metrics: { visitors: 100, conversions: 10, conversionRate: 10, cost: 50, revenue: 500 },
        },
      ],
      edges: [],
    });

    const created = await createSubfunnelForEntity({
      name: 'Sub Auto Real',
      ownerEntityType: 'node',
      ownerEntityId: 'auto-node',
      ownerEntityLabel: 'VSL Auto',
      parentFunnelId: parent.id,
      syncMode: 'rollup',
      nodes: [
        {
          id: 'c-in',
          type: 'landing',
          category: 'page',
          label: 'In',
          x: 0,
          y: 0,
          metrics: { visitors: 2000, conversions: 100, conversionRate: 5, cost: 200, revenue: 0 },
        },
        {
          id: 'c-sale',
          type: 'purchase',
          category: 'sales',
          label: 'Venda',
          x: 300,
          y: 0,
          metrics: { visitors: 100, conversions: 100, conversionRate: 100, cost: 0, revenue: 15000 },
        },
      ],
      edges: [],
    });

    // Save updated child funnel -> parent node automatically updates!
    await saveFunnel({
      ...created.childFunnel,
      nodes: created.childFunnel.nodes.map((n) =>
        n.id === 'c-sale' ? { ...n, metrics: { ...n.metrics, revenue: 25000 } } : n,
      ),
    });

    const reloadedParent = await getFunnel(parent.id);
    expect(reloadedParent!.nodes[0].metrics.revenue).toBe(25000);
  });

  it('computes inherited context and includes descendant subfunnels in presentation blueprint', async () => {
    const catalog = await listEnterpriseCatalog();
    const brand = catalog.brands[0];
    const parent = await createFunnel({
      name: 'Macro Apresentação',
      companyId: brand?.companyId,
      brandId: brand?.id,
      nodes: [
        {
          id: 'p1',
          type: 'whatsapp_flow',
          category: 'action',
          label: 'Disparo Principal',
          x: 0,
          y: 0,
          metrics: { visitors: 1000, conversions: 200, conversionRate: 20, cost: 100, revenue: 2000 },
          whatsappConfig: {
            exactMessage: 'Oi!',
            customerCondition: 'Lead quente',
            owner: 'Ana',
            window24hActive: true,
            followUpDeadlineHours: 2,
            nextStep: 'Oferta',
          },
        },
      ],
      edges: [],
    });

    const child = await createSubfunnelForEntity({
      name: 'Sub Whats Interno',
      ownerEntityType: 'node',
      ownerEntityId: 'p1',
      ownerEntityLabel: 'Disparo Principal',
      parentFunnelId: parent.id,
    });

    const all = await listFunnels();
    const inherited = computeInheritedContext(
      child.childFunnel,
      all,
      catalog.companies,
      catalog.brands,
      catalog.products,
    );
    expect(inherited.company?.id).toBe(brand?.companyId);
    expect(inherited.brand?.id).toBe(brand?.id);
    expect(inherited.lgpdRules.length).toBeGreaterThan(0);

    const desc = collectDescendantSubfunnels(parent, all);
    expect(desc.length).toBe(1);
    expect(desc[0].id).toBe(child.childFunnel.id);

    const reportWithout = buildPresentationBlueprint({
      funnel: parent,
      brand,
      products: catalog.products,
      allFunnels: all,
      includeSubfunnels: false,
    });
    expect(reportWithout.subfunnelsCountAvailable).toBe(1);
    expect(reportWithout.includeSubfunnels).toBe(false);
    expect(reportWithout.subfunnels?.length).toBe(0);

    const reportWith = buildPresentationBlueprint({
      funnel: parent,
      brand,
      products: catalog.products,
      allFunnels: all,
      includeSubfunnels: true,
    });
    expect(reportWith.includeSubfunnels).toBe(true);
    expect(reportWith.subfunnels?.length).toBe(1);
  });

  it('preserves fractal fields on JSON import and links multiple funnel-level subfunnels without overwriting', async () => {
    const childA = await importFunnelFromJson({
      name: 'Subfunil ZIP A',
      isSubfunnel: true,
      nodes: [
        {
          id: 'a1',
          type: 'landing',
          label: 'Entrada A',
          visitors: 100,
          conversionRate: 20,
        },
      ],
      edges: [],
    });
    expect(childA.isSubfunnel).toBe(true);

    const childB = await importFunnelFromJson({
      name: 'Subfunil ZIP B',
      nodes: [
        {
          id: 'b1',
          type: 'checkout',
          label: 'Checkout B',
          visitors: 50,
          conversionRate: 30,
        },
      ],
      edges: [],
    });

    const parent = await importFunnelFromJson({
      name: 'Macro ZIP',
      nodes: [
        {
          id: 'root-node',
          type: 'landing',
          label: 'Card Principal',
          visitors: 500,
          conversionRate: 10,
          childFunnelId: childA.id,
          childFunnelRelation: 'owned',
          childFunnelSyncMode: 'rollup',
        },
      ],
      edges: [],
    });
    expect(parent.nodes[0].childFunnelId).toBe(childA.id);
    expect(parent.nodes[0].childFunnelRelation).toBe('owned');
    expect(parent.nodes[0].childFunnelSyncMode).toBe('rollup');

    await linkExistingSubfunnel({
      childFunnelId: childA.id,
      ownerEntityType: 'funnel',
      ownerEntityId: parent.id,
      ownerEntityLabel: childA.name,
      parentFunnelId: parent.id,
      relation: 'owned',
    });
    const afterB = await linkExistingSubfunnel({
      childFunnelId: childB.id,
      ownerEntityType: 'funnel',
      ownerEntityId: parent.id,
      ownerEntityLabel: childB.name,
      parentFunnelId: parent.id,
      relation: 'owned',
    });

    const linkValues = Object.values(afterB.parentFunnel?.subfunnelLinks ?? {});
    expect(linkValues).toContain(childA.id);
    expect(linkValues).toContain(childB.id);

    const reloadedA = await getFunnel(childA.id);
    const reloadedB = await getFunnel(childB.id);
    expect(reloadedA?.parentFunnelId).toBe(parent.id);
    expect(reloadedA?.isSubfunnel).toBe(true);
    expect(reloadedB?.parentFunnelId).toBe(parent.id);
    expect(reloadedB?.isSubfunnel).toBe(true);

    const unlinked = await unlinkSubfunnelFromEntity({
      ownerEntityType: 'funnel',
      ownerEntityId: childA.id,
      parentFunnelId: parent.id,
    });
    expect(unlinked.unlinked).toBe(true);
    const remainingLinks = Object.values(unlinked.parentFunnel?.subfunnelLinks ?? {});
    expect(remainingLinks).not.toContain(childA.id);
    expect(remainingLinks).toContain(childB.id);
  });
});
